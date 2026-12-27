import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { HAIRCUTS } from "../lib/haircuts.ts";
import { SimulationError, applyHaircut } from "../lib/openai.ts";

const photo = new Blob(["foto"], { type: "image/jpeg" });
const answer = (body: unknown, status = 200) =>
  mock.method(globalThis, "fetch", async () => Response.json(body, { status }));

beforeEach(() => {
  process.env.OPENAI_API_KEY = "chave-de-teste";
  mock.method(console, "error", () => {});
});
afterEach(() => mock.restoreAll());

test("envia a fotografia e o corte, e devolve a imagem", async () => {
  const fetched = answer({ data: [{ b64_json: Buffer.from("resultado").toString("base64") }] });
  const image = await applyHaircut(photo, HAIRCUTS[0], "hidden");
  assert.equal(image.toString(), "resultado");
  const [, init] = fetched.mock.calls[0].arguments as unknown as [string, RequestInit];
  const form = init.body as FormData;
  assert.equal(form.get("size"), "1024x1536");
  assert.ok(String(form.get("prompt")).includes(HAIRCUTS[0].prompt));
  assert.equal(await (form.get("image") as Blob).text(), "foto");
});

test("só pede à IA para manter a cara quando ela é enviada", async () => {
  const promptFor = async (face: "hidden" | "visible") => {
    const fetched = answer({ data: [{ b64_json: "AA==" }] });
    await applyHaircut(photo, HAIRCUTS[0], face);
    const [, init] = fetched.mock.calls[0].arguments as unknown as [string, RequestInit];
    fetched.mock.restore();
    return String((init.body as FormData).get("prompt"));
  };
  assert.match(await promptFor("hidden"), /face has been hidden/);
  assert.match(await promptFor("visible"), /Keep the face, identity/);
});

test("junta o exemplo como segunda imagem e pede só o corte", async () => {
  const fetched = answer({ data: [{ b64_json: "AA==" }] });
  await applyHaircut(photo, { example: new Blob(["cabelo"], { type: "image/jpeg" }) }, "hidden");
  const [, init] = fetched.mock.calls[0].arguments as unknown as [string, RequestInit];
  const form = init.body as FormData;
  const images = await Promise.all(form.getAll("image[]").map((image) => (image as Blob).text()));
  assert.deepEqual(images, ["foto", "cabelo"]);
  assert.equal(form.get("image"), null);
  assert.match(String(form.get("prompt")), /haircut shown in the second image.*not its hair colour/s);
});

test("explica os erros da OpenAI", async () => {
  const cases: [number, string, RegExp][] = [
    [429, "insufficient_quota", /créditos/],
    [429, "rate_limit_exceeded", /minuto/],
    [400, "moderation_blocked", /recusou esta fotografia/],
    [401, "invalid_api_key", /chave/],
    [500, "server_error", /Tenta de novo/],
  ];
  for (const [status, code, message] of cases) {
    answer({ error: { code } }, status);
    await assert.rejects(applyHaircut(photo, HAIRCUTS[0], "hidden"), (error) => error instanceof SimulationError && message.test(error.message));
    mock.restoreAll();
    mock.method(console, "error", () => {});
  }
});
