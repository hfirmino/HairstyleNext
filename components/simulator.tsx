"use client";

import { type ChangeEvent, useRef, useState } from "react";
import { FaceError, hide, loadDetector, restore } from "../lib/face.ts";
import type { HiddenFace } from "../lib/face-mask.ts";
import { AGES, type Age, GENDERS, type Gender, type Haircut, LENGTHS, type Length } from "../lib/haircuts.ts";
import { Camera } from "./camera.tsx";
import { Framer } from "./framer.tsx";
import { Portrait } from "./portrait.tsx";

const PRICE = 0.05;
const MAX_MARKED = 6;
const PARALLEL = 3;
const formatPrice = (value: number) => value.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `sent` é a versão com a cara tapada, a única que sai do dispositivo. */
type Photo = { url: string; hidden: HiddenFace; sent: Blob; sentUrl: string };
type Result = { url?: string; busy?: boolean; error?: string };
type Props = { haircuts: Omit<Haircut, "prompt">[] };

export function Simulator({ haircuts }: Props) {
  const [step, setStep] = useState<"start" | "camera" | "frame" | "try">("start");
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [gender, setGender] = useState<Gender>("homem");
  const [length, setLength] = useState<Length | "todos">("todos");
  const [age, setAge] = useState<Age>("adulto");
  const [marked, setMarked] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [viewing, setViewing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [hiding, setHiding] = useState(false);
  const [split, setSplit] = useState(50);
  const file = useRef<HTMLInputElement>(null);
  const photoArea = useRef<HTMLElement>(null);
  const comparison = useRef<HTMLElement>(null);

  const visible = haircuts.filter(
    (cut) => cut.gender === gender && cut.ages.includes(age) && (length === "todos" || cut.length === length),
  );
  const compared = marked.map((id) => haircuts.find((cut) => cut.id === id)!);
  const pending = compared.filter((cut) => !results[cut.id]?.url);
  const busy = Object.values(results).some((result) => result.busy);
  const viewed = haircuts.find((cut) => cut.id === viewing);
  const viewedUrl = viewed && results[viewed.id]?.url;

  async function openPhoto(blob: Blob) {
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(image.src);
      setError("Não consegui abrir essa fotografia. Usa um ficheiro JPG ou PNG.");
      setStep(photo ? "try" : "start");
      return;
    }
    if (source) URL.revokeObjectURL(source.src);
    setSource(image);
    setError("");
    setStep("frame");
    loadDetector().catch(() => {}); // Adianta a descarga; se falhar, usePhoto tenta de novo e avisa.
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (chosen) void openPhoto(chosen);
  }

  async function usePhoto(blob: Blob) {
    setHiding(true);
    setError("");
    let result: Awaited<ReturnType<typeof hide>>;
    try {
      result = await hide(blob);
    } catch (error) {
      if (!(error instanceof FaceError)) console.error(error);
      setError(error instanceof FaceError ? error.message : "Não consegui tapar a cara nesta fotografia. Experimenta outra.");
      return;
    } finally {
      setHiding(false);
    }
    if (photo) {
      URL.revokeObjectURL(photo.url);
      URL.revokeObjectURL(photo.sentUrl);
    }
    Object.values(results).forEach(({ url }) => url && URL.revokeObjectURL(url));
    setResults({});
    setViewing(null);
    setPhoto({ ...result, url: URL.createObjectURL(blob), sentUrl: URL.createObjectURL(result.sent) });
    setStep("try");
  }

  function toggle(id: string) {
    setMarked((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));
  }

  async function simulate(id: string, { sent, hidden }: Photo) {
    const save = (result: Result) => setResults((current) => ({ ...current, [id]: result }));
    try {
      const form = new FormData();
      form.set("photo", sent, "photo.jpg");
      form.set("haircut", id);
      const response = await fetch("/api/simulate", { method: "POST", body: form });
      if (response.ok) {
        save({ url: URL.createObjectURL(await restore(hidden, await response.blob())) });
      } else {
        const reply = await response.json().catch(() => null);
        save({ error: reply?.error ?? "Algo falhou no servidor. Tenta de novo." });
      }
    } catch (error) {
      save({ error: error instanceof FaceError ? error.message : "Sem ligação ao servidor. Tenta de novo." });
    }
  }

  async function generate(ids: string[]) {
    if (!photo) return;
    for (const id of ids) if (results[id]?.url) URL.revokeObjectURL(results[id].url);
    if (viewing && ids.includes(viewing)) setViewing(null);
    setResults((current) => ({ ...current, ...Object.fromEntries(ids.map((id) => [id, { busy: true }])) }));
    requestAnimationFrame(() => comparison.current?.scrollIntoView({ block: "start" }));
    const queue = [...ids];
    const work = async () => {
      for (let id = queue.shift(); id; id = queue.shift()) await simulate(id, photo);
    };
    await Promise.all(Array.from({ length: PARALLEL }, work));
  }

  function view(id: string) {
    setViewing(id);
    setSplit(50);
    photoArea.current?.scrollIntoView({ block: "start" });
  }

  return (
    <main className="simulator">
      <h1>Simulador de cortes</h1>
      <input ref={file} type="file" accept="image/*" hidden onChange={chooseFile} aria-label="Fotografia" />

      <section className="photo" ref={photoArea}>
        {step === "camera" && <Camera onPhoto={openPhoto} onClose={() => setStep(photo ? "try" : "start")} />}
        {step === "frame" && source && (
          <>
            <Framer
              key={source.src}
              image={source}
              busy={hiding}
              onDone={usePhoto}
              onCancel={() => { setError(""); setStep(photo ? "try" : "start"); }}
            />
            <p className="error" role="alert">{error}</p>
          </>
        )}
        {(step === "start" || step === "try") && (
          <>
            <div className="stage">
              {photo ? <img src={photo.url} alt="Antes" /> : <Portrait />}
              {viewed && viewedUrl && (
                <>
                  <img src={viewedUrl} alt={`Depois: ${viewed.name}`} style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
                  <span className="divider" style={{ left: `${split}%` }} />
                  <span className="tag before">Antes</span>
                  <span className="tag after">{viewed.name}</span>
                  <input
                    className="split"
                    type="range"
                    min="0"
                    max="100"
                    value={split}
                    onChange={(event) => setSplit(Number(event.target.value))}
                    aria-label="Comparar antes e depois"
                  />
                </>
              )}
            </div>
            <div className="actions">
              <button className={photo ? "" : "primary"} disabled={busy} onClick={() => file.current?.click()}>
                {photo ? "Trocar fotografia" : "Carregar fotografia"}
              </button>
              <button disabled={busy} onClick={() => { setError(""); setStep("camera"); }}>Usar a câmara</button>
              {viewed && viewedUrl && (
                <button disabled={busy} onClick={() => generate([viewed.id])}>Gerar de novo</button>
              )}
            </div>
            <p className="error" role="alert">{error}</p>
          </>
        )}
      </section>

      <section className="choice">
        <Options label="Para" options={GENDERS} value={gender} onChange={setGender} />
        <Options label="Idade" options={AGES} value={age} onChange={setAge} />
        <Options label="Tamanho" options={[{ id: "todos", name: "Todos" }, ...LENGTHS]} value={length} onChange={setLength} />
        <fieldset className="cuts" disabled={busy}>
          <legend>Marca os cortes a comparar</legend>
          <div className="list">
            {visible.map((cut) => (
              <label key={cut.id} className="cut">
                <input
                  type="checkbox"
                  checked={marked.includes(cut.id)}
                  disabled={!marked.includes(cut.id) && marked.length >= MAX_MARKED}
                  onChange={() => toggle(cut.id)}
                />
                <span>
                  <strong>{cut.name}</strong>
                  <small>{cut.detail}</small>
                </span>
                {results[cut.id]?.url && <em>Feito</em>}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="hint" role="status">
          {marked.length} de {MAX_MARKED} marcados. Mudar os filtros não apaga o que marcaste.
        </p>
        <button
          className="primary"
          onClick={() => generate(pending.map((cut) => cut.id))}
          disabled={busy || !pending.length || step !== "try"}
        >
          {busy
            ? "A cortar…"
            : pending.length
              ? `Gerar ${pending.length} ${pending.length === 1 ? "corte" : "cortes"} (cerca de ${formatPrice(pending.length * PRICE)} $)`
              : marked.length
                ? "Cortes prontos"
                : "Marca pelo menos um corte"}
        </button>
        {!photo && marked.length > 0 && <p className="hint">Falta a fotografia para poderes gerar os cortes.</p>}
        <p className="hint">
          Usa só fotografias de adultos. A cara é tapada neste dispositivo e só depois a fotografia segue para a OpenAI: vão o
          cabelo, o contorno da cabeça, a roupa e o fundo. Esta aplicação não guarda nada, e as imagens desaparecem quando
          fechas a página.
        </p>
        {photo && (
          <details>
            <summary>Ver o que é enviado</summary>
            <img src={photo.sentUrl} alt="A tua fotografia com a cara tapada" />
          </details>
        )}
      </section>

      {photo && compared.some((cut) => results[cut.id]) && (
        <section className="comparison" ref={comparison}>
          <h2>Lado a lado</h2>
          <p className="hint">Tira os que não te convencem até ficarem só os preferidos. Podes voltar a marcá-los sem pagar.</p>
          <ul>
            <li>
              <img src={photo.url} alt="Fotografia original" />
              <strong>Original</strong>
            </li>
            {compared.map((cut) => {
              const result = results[cut.id];
              if (!result) return null;
              return (
                <li key={cut.id}>
                  {result.url ? (
                    <img src={result.url} alt={cut.name} />
                  ) : (
                    <div className="placeholder">
                      {result.busy ? <p className="working">A cortar…</p> : <p className="error" role="alert">{result.error}</p>}
                    </div>
                  )}
                  <strong>{cut.name}</strong>
                  <div className="card-actions">
                    {result.url && <button onClick={() => view(cut.id)}>Antes e depois</button>}
                    {result.url && <a className="button" href={result.url} download={`${cut.id}.jpg`}>Guardar</a>}
                    {result.error && <button disabled={busy} onClick={() => generate([cut.id])}>Tentar de novo</button>}
                    {!result.busy && <button onClick={() => toggle(cut.id)}>Tirar</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}

type OptionsProps<T extends string> = {
  label: string;
  options: { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
};

function Options<T extends string>({ label, options, value, onChange }: OptionsProps<T>) {
  return (
    <fieldset className="options">
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={option.id}>
          <input type="radio" name={label} checked={option.id === value} onChange={() => onChange(option.id)} />
          <span>{option.name}</span>
        </label>
      ))}
    </fieldset>
  );
}
