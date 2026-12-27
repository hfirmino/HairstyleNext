import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_SECONDS, createSession, isPassword } from "../../../lib/auth.ts";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isPassword(body?.password)) {
    // Torna lenta a tentativa de adivinhar a palavra-passe.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return Response.json({ error: "Palavra-passe errada." }, { status: 401 });
  }
  (await cookies()).set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    sameSite: "strict",
    secure: new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
    maxAge: SESSION_SECONDS,
    path: "/",
  });
  return Response.json({ ok: true });
}
