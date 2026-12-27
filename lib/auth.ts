import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "session";
export const SESSION_SECONDS = 60 * 60 * 24 * 30;
const MIN_PASSWORD_LENGTH = 12;

/** Sem palavra-passe válida a aplicação fica fechada, porque cada imagem é paga. */
export function appPassword(): string | null {
  const password = process.env.APP_PASSWORD ?? "";
  return password.length >= MIN_PASSWORD_LENGTH ? password : null;
}

function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function sign(expires: string, password: string): string {
  return createHmac("sha256", password).update(`session:${expires}`).digest("base64url");
}

export function isPassword(attempt: unknown): boolean {
  const password = appPassword();
  return password !== null && typeof attempt === "string" && sameText(attempt, password);
}

export function createSession(now = Date.now()): string {
  const password = appPassword();
  if (!password) throw new Error("APP_PASSWORD em falta");
  const expires = String(now + SESSION_SECONDS * 1000);
  return `${expires}.${sign(expires, password)}`;
}

export function isSession(value: string | undefined, now = Date.now()): boolean {
  const password = appPassword();
  if (!password || !value) return false;
  const [expires, signature, extra] = value.split(".");
  if (!expires || !signature || extra !== undefined) return false;
  return sameText(signature, sign(expires, password)) && Number(expires) > now;
}
