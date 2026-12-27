import assert from "node:assert/strict";
import { test } from "node:test";
import { type Pixels, hideFace, restoreFace } from "../lib/face-mask.ts";

const W = 400;
const H = 600;
const FACE = { x: 200, y: 300, rx: 90, ry: 125 };
const inFace = (x: number, y: number, grow = 0) =>
  ((x - FACE.x) / (FACE.rx + grow)) ** 2 + ((y - FACE.y) / (FACE.ry + grow)) ** 2 <= 1;

function paint(colour: (x: number, y: number) => number[]): Pixels {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...colour(x, y), 255], (y * W + x) * 4);
  return { data, width: W, height: H };
}

/** Cara oval com cabelo escuro por cima, fundo azul e um "olho" verde que não pode sair do dispositivo. */
const isEye = (x: number, y: number) => Math.hypot(x - 160, y - 280) < 10;
const photo = paint((x, y) =>
  isEye(x, y) ? [0, 255, 0] : inFace(x, y) ? [200, 150, 130] : inFace(x, y, 30) && y < 260 ? [40, 30, 30] : [90, 120, 200],
);
const classes = (fringe = 0) =>
  Uint8Array.from({ length: W * H }, (_, i) => {
    const [x, y] = [i % W, Math.floor(i / W)];
    if (inFace(x, y)) return y < fringe ? 1 : 3;
    return inFace(x, y, 30) && y < 260 ? 1 : 0;
  });
const landmarks = Array.from({ length: 478 }, (_, i) => ({
  x: FACE.x + FACE.rx * 0.95 * Math.cos(i),
  y: FACE.y + FACE.ry * 0.95 * Math.sin(i),
}));
landmarks[468] = { x: 160, y: 280 };
landmarks[473] = { x: 240, y: 280 };
landmarks[152] = { x: 200, y: 420 };

const at = (image: Pixels, x: number, y: number) => [...image.data.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];

function hidden() {
  const result = hideFace(photo, classes(), landmarks);
  assert.ok(result && result !== "hair");
  return result;
}

test("a imagem enviada tem a cara toda da mesma cor e o resto igual", () => {
  const { covered } = hidden();
  const tone = at(covered, 200, 300);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inFace(x, y)) assert.deepEqual(at(covered, x, y), tone);
  assert.deepEqual(at(covered, 20, 20), at(photo, 20, 20));
});

test("repõe a cara original e deixa o cabelo novo à frente", () => {
  const face = hidden();
  const fringe = (x: number, y: number) => Math.abs(x - 200) < 25 && y > 150 && y < 240;
  const generated = paint((x, y) => (fringe(x, y) ? [230, 200, 60] : at(face.covered, x, y)));
  const result = restoreFace(face, generated)!;
  assert.deepEqual(at(result, 160, 280), [0, 255, 0]);
  assert.deepEqual(at(result, 200, 200), [230, 200, 60]);
  assert.deepEqual(at(result, 20, 20), at(photo, 20, 20));
});

test("recusa um resultado em que a IA desenhou por cima da forma", () => {
  const noise = paint((x, y) => [(x * 7) % 256, (y * 5) % 256, (x * y) % 256]);
  assert.equal(restoreFace(hidden(), noise), null);
});

test("recusa fotografias em que não pode garantir o resultado", () => {
  assert.equal(hideFace(photo, classes(), []), null);
  assert.equal(hideFace(photo, new Uint8Array(10), landmarks), null);
  assert.equal(hideFace(photo, classes(250), landmarks), "hair");
});
