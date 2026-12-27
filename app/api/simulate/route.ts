import { cookies } from "next/headers";
import { SESSION_COOKIE, isSession } from "../../../lib/auth.ts";
import { HAIRCUTS } from "../../../lib/haircuts.ts";
import { type Cut, SimulationError, applyHaircut } from "../../../lib/openai.ts";

export const maxDuration = 300;
/** Soma das duas imagens; a Vercel recusa pedidos acima de 4,5 MB. */
const MAX_BYTES = 4_000_000;

const fail = (error: string, status: number) => Response.json({ error }, { status });

const isJpeg = (value: unknown): value is Blob => value instanceof Blob && value.type === "image/jpeg" && value.size > 0;

export async function POST(request: Request) {
  if (!isSession((await cookies()).get(SESSION_COOKIE)?.value)) {
    return fail("A sessão terminou. Recarrega a página para entrares de novo.", 401);
  }
  const form = await request.formData().catch(() => null);
  const photo = form?.get("photo");
  const example = form?.get("example");
  let cut: Cut | undefined;
  if (example) {
    if (!isJpeg(example)) return fail("A fotografia de exemplo não é válida.", 400);
    cut = { example };
  } else {
    cut = HAIRCUTS.find((haircut) => haircut.id === form?.get("haircut"));
    if (!cut) return fail("Esse corte não existe.", 400);
  }
  if (!isJpeg(photo) || photo.size + ("example" in cut ? cut.example.size : 0) > MAX_BYTES) {
    return fail("A fotografia não é válida.", 400);
  }
  const face = form?.get("face");
  if (face !== "hidden" && face !== "visible") return fail("Recarrega a página e tenta de novo.", 400);
  try {
    const image = await applyHaircut(photo, cut, face);
    return new Response(image, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SimulationError) return fail(error.message, error.status);
    throw error;
  }
}
