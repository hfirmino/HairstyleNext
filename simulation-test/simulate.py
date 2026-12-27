"""Compara modelos de IA a aplicar cortes de cabelo a fotografias.

Uso: python3 simulate.py [--run] [--models ...] [--haircuts ...]
Sem --run mostra apenas o plano e o custo estimado, sem contactar nenhum serviço.
"""
import argparse
import base64
import html
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image, ImageCms, ImageOps

HERE = Path(__file__).resolve().parent
PHOTO_TYPES = {".jpg", ".jpeg", ".png", ".webp"}
MAX_SIDE = 1536
GEMINI_URL = os.environ.get("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1")
OPENAI_URL = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1")

# "estimate" é o custo reservado antes de cada pedido, em dólares, com margem.
# "image_price" é o preço fixo por imagem de saída (Dezembro de 2026).
MODELS = {
    "gemini-2.5-flash-image": {"provider": "gemini", "estimate": 0.045, "image_price": 0.039, "input_per_million": 0.30},
    "gemini-3.1-flash-image": {"provider": "gemini", "estimate": 0.075, "image_price": 0.067, "input_per_million": 0.50},
    "gpt-image-2.6-sunburst": {"provider": "openai", "estimate": 0.08},
}
OPENAI_RATES = {"image_in": 8.0, "text_in": 5.0, "out": 30.0}

PROMPT = (
    "Edit this photo so the person has {haircut}. Change only the hair on the head. "
    "Keep the face, identity, expression, skin tone, facial hair, body, clothing, background, "
    "camera angle and framing exactly the same. Keep the person's natural hair colour. "
    "Make the hairline, lighting and shadows look natural, like a real photograph."
)


class ServiceError(Exception):
    def __init__(self, message, may_be_charged):
        super().__init__(message)
        self.may_be_charged = may_be_charged


def prepare_photo(path):
    """Devolve um JPEG sRGB, já rodado, reduzido e sem metadados (como a localização)."""
    with Image.open(path) as source:
        image = ImageOps.exif_transpose(source)
        profile = source.info.get("icc_profile")
        if profile:
            image = ImageCms.profileToProfile(
                image, ImageCms.ImageCmsProfile(io.BytesIO(profile)),
                ImageCms.createProfile("sRGB"), outputMode="RGB")
        image = image.convert("RGB")
    image.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
    clean = Image.new("RGB", image.size)
    clean.paste(image)
    out = io.BytesIO()
    clean.save(out, "JPEG", quality=92)
    return out.getvalue(), clean.size


def post(url, headers, body, content_type):
    request = urllib.request.Request(url, data=body, headers={**headers, "Content-Type": content_type})
    try:
        with urllib.request.urlopen(request, timeout=240) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", "replace")[:400]
        raise ServiceError(f"HTTP {error.code}: {detail}", error.code >= 500) from error
    except (OSError, ValueError) as error:
        raise ServiceError(f"Sem resposta válida: {error}", True) from error


def edit_gemini(model, photo, size, prompt):
    body = {"contents": [{"parts": [
        {"text": prompt},
        {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(photo).decode()}},
    ]}]}
    key = os.environ.get("GEMINI_API_KEY", "placeholder")
    reply = post(f"{GEMINI_URL}/models/{model}:generateContent", {"x-goog-api-key": key},
                 json.dumps(body).encode(), "application/json")
    for candidate in reply.get("candidates", []):
        for part in candidate.get("content", {}).get("parts", []):
            data = part.get("inlineData") or part.get("inline_data")
            if data and not part.get("thought"):
                tokens = reply.get("usageMetadata", {}).get("promptTokenCount", 0)
                config = MODELS[model]
                cost = config["image_price"] + tokens * config["input_per_million"] / 1e6
                return base64.b64decode(data["data"]), cost
    reason = reply.get("promptFeedback") or [c.get("finishReason") for c in reply.get("candidates", [])]
    raise ServiceError(f"O modelo não devolveu imagem: {reason}", True)


def openai_size(size):
    ratio = size[0] / size[1]
    return "1024x1536" if ratio < 0.85 else "1536x1024" if ratio > 1.18 else "1024x1024"


def multipart(fields, filename, photo):
    boundary = "----" + os.urandom(16).hex()
    chunks = []
    for name, value in fields.items():
        chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{filename}"\r\n'
                  "Content-Type: image/jpeg\r\n\r\n".encode())
    chunks += [photo, f"\r\n--{boundary}--\r\n".encode()]
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def edit_openai(model, photo, size, prompt):
    fields = {"model": model, "prompt": prompt, "quality": "medium",
              "size": openai_size(size), "output_format": "jpeg"}
    body, content_type = multipart(fields, "photo.jpg", photo)
    key = os.environ.get("OPENAI_API_KEY", "placeholder")
    reply = post(f"{OPENAI_URL}/images/edits", {"Authorization": f"Bearer {key}"}, body, content_type)
    if not reply.get("data") or not reply["data"][0].get("b64_json"):
        raise ServiceError("O modelo não devolveu imagem", True)
    usage = reply.get("usage")
    if usage:
        details = usage.get("input_tokens_details", {})
        text = details.get("text_tokens", 0)
        image = details.get("image_tokens", usage["input_tokens"] - text)
        cost = (image * OPENAI_RATES["image_in"] + text * OPENAI_RATES["text_in"]
                + usage["output_tokens"] * OPENAI_RATES["out"]) / 1e6
    else:
        cost = MODELS[model]["estimate"]
    return base64.b64decode(reply["data"][0]["b64_json"]), cost


EDITORS = {"gemini": edit_gemini, "openai": edit_openai}


def load_log(results):
    path = results / "log.jsonl"
    return [json.loads(line) for line in path.read_text("utf-8").splitlines()] if path.exists() else []


def write_report(results, photos, haircuts, models, log):
    entries = {(e["photo"], e["haircut"], e["model"]): e for e in log}
    parts = ["<!doctype html><html lang='pt'><meta charset='utf-8'>"
             "<meta name='viewport' content='width=device-width'><title>Comparação de cortes</title>"
             "<style>body{font:16px system-ui;margin:24px}table{border-collapse:collapse}"
             "td,th{padding:8px;vertical-align:top;text-align:left}img{width:260px;border-radius:6px}</style>"
             "<h1>Comparação de cortes</h1>"]
    for photo in photos:
        parts.append(f"<h2>{html.escape(photo.stem)}</h2><table><tr><th>Corte<th>Original"
                     + "".join(f"<th>{html.escape(m)}" for m in models))
        for cut in haircuts:
            parts.append(f"<tr><th>{html.escape(cut['name'])}<td><img src='{photo.stem}/original.jpg' alt='Original'>")
            for model in models:
                entry = entries.get((photo.stem, cut["id"], model))
                if entry and entry["ok"]:
                    parts.append(f"<td><img src='{photo.stem}/{cut['id']}--{model}.jpg' alt='{html.escape(cut['name'])}'>"
                                 f"<br>{entry['cost']:.3f} $, {entry['seconds']:.0f} s")
                else:
                    parts.append(f"<td>{html.escape(entry['error']) if entry else 'Por gerar'}")
        parts.append("</table>")
    (results / "index.html").write_text("".join(parts), "utf-8")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--run", action="store_true", help="faz os pedidos pagos")
    parser.add_argument("--photos", type=Path, default=HERE / "photos")
    parser.add_argument("--results", type=Path, default=HERE / "results")
    parser.add_argument("--models", nargs="+", choices=MODELS, default=list(MODELS))
    parser.add_argument("--haircuts", nargs="+", help="ids de haircuts.json")
    parser.add_argument("--limit", type=float, default=4.5, help="gasto máximo por serviço, em dólares")
    args = parser.parse_args(argv)

    haircuts = json.loads((HERE / "haircuts.json").read_text("utf-8"))
    if args.haircuts:
        unknown = set(args.haircuts) - {c["id"] for c in haircuts}
        if unknown:
            parser.error(f"cortes desconhecidos: {', '.join(sorted(unknown))}")
        haircuts = [c for c in haircuts if c["id"] in args.haircuts]
    photos = sorted(p for p in args.photos.glob("*") if p.suffix.lower() in PHOTO_TYPES)
    if not photos:
        parser.error(f"não há fotografias em {args.photos}")
    if len({p.stem for p in photos}) != len(photos):
        parser.error("há fotografias com o mesmo nome e extensões diferentes")

    log = load_log(args.results)
    done = {(e["photo"], e["haircut"], e["model"]) for e in log if e["ok"]}
    # Um corte por todos os modelos de cada vez, para comparar mesmo que o limite chegue a meio.
    jobs = [(p, c, m) for c in haircuts for p in photos for m in args.models
            if (p.stem, c["id"], m) not in done]
    estimate = sum(MODELS[m]["estimate"] for _, _, m in jobs)
    print(f"{len(jobs)} imagens por gerar, no máximo cerca de {estimate:.2f} $")
    if not args.run:
        print("Nada foi enviado. Usa --run para fazer os pedidos pagos.")
        return 0

    args.results.mkdir(parents=True, exist_ok=True)
    prepared = {}
    for photo in photos:
        prepared[photo] = prepare_photo(photo)
        (args.results / photo.stem).mkdir(exist_ok=True)
        (args.results / photo.stem / "original.jpg").write_bytes(prepared[photo][0])

    spent = dict.fromkeys(EDITORS, 0.0)
    for entry in log:
        spent[MODELS[entry["model"]]["provider"]] += entry["cost"]
    stopped, failures = set(), 0
    for photo, cut, model in jobs:
        config = MODELS[model]
        provider = config["provider"]
        if provider in stopped:
            continue
        if spent[provider] + config["estimate"] > args.limit:
            print(f"{provider}: limite de {args.limit:.2f} $ atingido")
            stopped.add(provider)
            continue
        entry = {"photo": photo.stem, "haircut": cut["id"], "model": model}
        start = time.monotonic()
        try:
            image, cost = EDITORS[provider](model, *prepared[photo], PROMPT.format(haircut=cut["prompt"]))
            with Image.open(io.BytesIO(image)) as result:
                result.convert("RGB").save(args.results / photo.stem / f"{cut['id']}--{model}.jpg", quality=92)
            entry.update(ok=True, cost=cost)
        except (ServiceError, OSError) as error:
            failures += 1
            charged = getattr(error, "may_be_charged", True)
            entry.update(ok=False, cost=config["estimate"] if charged else 0.0, error=str(error))
            # O Gemini responde 400, e não 401, a uma chave inválida.
            if str(error).startswith(("HTTP 401", "HTTP 403", "HTTP 429")) or "API key not valid" in str(error):
                stopped.add(provider)
        entry["seconds"] = round(time.monotonic() - start, 1)
        spent[provider] += entry["cost"]
        log.append(entry)
        with (args.results / "log.jsonl").open("a", encoding="utf-8") as file:
            file.write(json.dumps(entry, ensure_ascii=False) + "\n")
        print(f"{photo.stem} / {cut['id']} / {model}: {'ok' if entry['ok'] else entry['error']}")

    write_report(args.results, photos, haircuts, args.models, log)
    print("Gasto estimado: " + ", ".join(f"{k} {v:.2f} $" for k, v in spent.items()))
    print(f"Comparação: {args.results / 'index.html'}")
    return 1 if failures or stopped else 0


if __name__ == "__main__":
    sys.exit(main())
