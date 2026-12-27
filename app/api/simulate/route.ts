import { cookies } from "next/headers";
import { SESSION_COOKIE, isSession } from "../../../lib/auth.ts";
import { HAIRCUTS } from "../../../lib/haircuts.ts";
import { SimulationError, applyHaircut } from "../../../lib/openai.ts";

export const maxDuration = 300;
const MAX_PHOTO_BYTES = 4_000_000;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!isSession((await cookies()).get(SESSION_COOKIE)?.value)) {
    return fail("A sessão terminou. Recarrega a página para entrares de novo.", 401);
  }
  const form = await request.formData().catch(() => null);
  const photo = form?.get("photo");
  const haircut = HAIRCUTS.find((cut) => cut.id === form?.get("haircut"));
  if (!haircut) return fail("Esse corte não existe.", 400);
  if (!(photo instanceof Blob) || photo.type !== "image/jpeg" || !photo.size || photo.size > MAX_PHOTO_BYTES) {
    return fail("A fotografia não é válida.", 400);
  }
  const face = form?.get("face");
  if (face !== "hidden" && face !== "visible") return fail("Recarrega a página e tenta de novo.", 400);
  try {
    const image = await applyHaircut(photo, haircut, face);
    return new Response(image, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SimulationError) return fail(error.message, error.status);
    throw error;
  }
}
