/** A fotografia chega já recortada a esta proporção, para o antes e o depois coincidirem. */
const SIZE = "1024x1536";
const TIMEOUT_MS = 240_000;

export class SimulationError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** "hidden": a cara chega tapada por uma forma lisa, que o browser usa depois para repor a original (ver face-mask.ts). */
export type FaceMode = "hidden" | "visible";

/** Um corte do catálogo, descrito por palavras, ou o cabelo isolado de uma fotografia de exemplo (ver example-hair.ts). */
export type Cut = { prompt: string } | { example: Blob };

const FROM_EXAMPLE =
  " The second image is only a reference for the haircut. It shows hair cut out of another photo, over flat coloured shapes " +
  "that stand for a head, clothes and background. Reproduce that haircut on the person in the first image: the same length " +
  "relative to the ears, chin and shoulders, and the same layers, volume, texture, parting, fringe and sides. If it is seen " +
  "from another angle, show the same haircut from the angle of the first image. Take nothing else from the second image: " +
  "not its hair colour, flat shapes, body, clothing, background or framing, and ignore any beard in it.";

function buildPrompt(cut: Cut, face: FaceMode): string {
  const example = "example" in cut;
  const wanted = example ? "the haircut shown in the second image" : cut.prompt;
  return describe(example ? "first image" : "photo", wanted, face) + (example ? FROM_EXAMPLE : "");
}

function describe(photo: string, wanted: string, face: FaceMode): string {
  if (face === "visible") {
    return (
      `Edit the ${photo} so the person has ${wanted}. Change only the hair on the head. ` +
      "Keep the face, identity, apparent age, expression, skin tone, facial hair, body, clothing, background, " +
      "camera angle and framing exactly the same. Keep the person's natural hair colour. " +
      "Make the hairline, lighting and shadows look natural, like a real photograph."
    );
  }
  return (
    `The ${photo} shows a person whose whole face has been hidden for privacy behind a flat, featureless, single-colour shape. ` +
    `Give this person ${wanted}. Change only the hair on the head. ` +
    "The flat shape stands exactly where the face, ears and beard are: keep it flat, featureless and the same colour, size " +
    "and position, and do NOT draw eyes, nose, mouth, beard or glasses. The hair grows from the top edge of the shape, like " +
    "a natural hairline, and may fall in front of the shape where the haircut requires it. Keep the body, clothing, " +
    "background, camera angle and framing exactly the same. Keep the person's natural hair colour. Photorealistic hair, same lighting."
  );
}

function explain(status: number, code: string | undefined): SimulationError {
  if (code === "insufficient_quota" || code === "billing_hard_limit_reached") {
    return new SimulationError("A conta da OpenAI ficou sem créditos. Carrega-a e tenta de novo.", 502);
  }
  if (code === "moderation_blocked") {
    return new SimulationError("A OpenAI recusou esta fotografia. Experimenta outra.", 422);
  }
  if (status === 401 || status === 403) {
    return new SimulationError("A OpenAI recusou a chave. Verifica a OPENAI_API_KEY.", 502);
  }
  if (status === 429) {
    return new SimulationError("Demasiados pedidos seguidos. Espera um minuto e tenta de novo.", 429);
  }
  return new SimulationError("A OpenAI não conseguiu criar a imagem. Tenta de novo.", 502);
}

export async function applyHaircut(photo: Blob, cut: Cut, face: FaceMode): Promise<Buffer<ArrayBuffer>> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new SimulationError("Falta configurar a OPENAI_API_KEY no servidor.", 500);

  const form = new FormData();
  form.set("model", process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.6-sunburst");
  form.set("prompt", buildPrompt(cut, face));
  form.set("quality", "medium");
  form.set("size", SIZE);
  form.set("output_format", "jpeg");
  if ("example" in cut) {
    form.append("image[]", photo, "photo.jpg");
    form.append("image[]", cut.example, "haircut.jpg");
  } else {
    form.set("image", photo, "photo.jpg");
  }

  const base = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  let status: number;
  let reply: { data?: { b64_json?: string }[]; error?: { code?: string; message?: string } };
  try {
    const response = await fetch(`${base}/images/edits`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = response.status;
    reply = await response.json();
  } catch (error) {
    console.error("OpenAI sem resposta válida:", error);
    throw new SimulationError("A OpenAI não respondeu. Tenta de novo daqui a pouco.", 504);
  }
  const image = reply.data?.[0]?.b64_json;
  if (status !== 200 || !image) {
    console.error("Erro da OpenAI:", status, reply.error?.code, reply.error?.message);
    throw explain(status, reply.error?.code);
  }
  return Buffer.from(image, "base64");
}
