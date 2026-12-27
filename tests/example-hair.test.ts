import assert from "node:assert/strict";
import { test } from "node:test";
import { hairBox, isolateHair } from "../lib/example-hair.ts";

const W = 400;
const H = 600;
const HAIR_TONE = [40, 30, 30];
/** Tudo o que não é cabelo é verde, uma cor que não pode aparecer no resultado. */
const SECRET = [0, 255, 0];

const inFace = (x: number, y: number) => ((x - 200) / 80) ** 2 + ((y - 280) / 110) ** 2 <= 1;
const inHead = (x: number, y: number) => ((x - 200) / 110) ** 2 + ((y - 270) / 140) ** 2 <= 1;
const isBeard = (x: number, y: number) => inFace(x, y) && y > 340;
const classes = Uint8Array.from({ length: W * H }, (_, i) => {
  const [x, y] = [i % W, Math.floor(i / W)];
  if (isBeard(x, y)) return 1;
  if (inFace(x, y)) return 3;
  if (inHead(x, y)) return 1;
  return y > 450 ? 4 : 0;
});
const data = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) {
  const [x, y] = [i % W, Math.floor(i / W)];
  data.set([...(classes[i] === 1 && !isBeard(x, y) ? HAIR_TONE : SECRET), 255], i * 4);
}
const face = Array.from({ length: 478 }, (_, i) => ({ x: 200 + 85 * Math.cos(i), y: 280 + 115 * Math.sin(i) }));
face[468] = { x: 160, y: 270 };
face[473] = { x: 240, y: 270 };

test("deixa passar o cabelo e tapa a cara, a barba, a roupa e o fundo", () => {
  const { data: out } = isolateHair({ data, width: W, height: H }, classes, face);
  const at = (x: number, y: number) => [...out.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];
  assert.deepEqual(at(200, 150), HAIR_TONE);
  const flat = [at(200, 280), at(200, 370), at(200, 550), at(20, 20)];
  for (const colour of flat) assert.notDeepEqual(colour, SECRET);
  for (let i = 0; i < W * H; i++) {
    const [x, y] = [i % W, Math.floor(i / W)];
    if (inFace(x, y)) assert.deepEqual(at(x, y), flat[0], `cara à vista em ${x},${y}`);
  }
});

test("a zona do cabelo inclui a cabeça e ignora manchas soltas", () => {
  const noisy = classes.slice();
  noisy[5 * W + 5] = 1;
  const box = hairBox(noisy, W, H)!;
  assert.ok(box.left > 20 && box.left < 90 && box.top > 60 && box.top < 130);
  assert.ok(box.left + box.width > 310 && box.top + box.height > 410);
});

test("recusa fotografias sem cabelo", () => {
  assert.equal(hairBox(new Uint8Array(W * H), W, H), null);
});
