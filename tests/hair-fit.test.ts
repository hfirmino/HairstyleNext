import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import type { Pixels } from "../lib/face-mask.ts";
import { findPiece, fitHair, placePiece, readHead } from "../lib/hair-fit.ts";
import pieces from "../lib/hair-pieces.json" with { type: "json" };

const W = 400;
const H = 600;
const SKIN = [200, 150, 130];
const WALL = [90, 120, 200];
const inFace = (x: number, y: number, grow = 0) => ((x - 200) / (90 + grow)) ** 2 + ((y - 300) / (125 + grow)) ** 2 <= 1;
const isEye = (x: number, y: number) => Math.hypot(x - 160, y - 280) < 10;
/** Cabelo antigo até abaixo do queixo, para sobrar quando o corte novo é curto. */
const isOldHair = (x: number, y: number) => !inFace(x, y) && inFace(x, y, 40);

function paint(colour: (x: number, y: number) => number[]): Pixels {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set(colour(x, y), (y * W + x) * 4);
  return { data, width: W, height: H };
}
const photo = paint((x, y) => [...(isEye(x, y) ? [0, 255, 0] : inFace(x, y) ? SKIN : isOldHair(x, y) ? [40, 30, 30] : WALL), 255]);
const classes = Uint8Array.from({ length: W * H }, (_, i) => {
  const [x, y] = [i % W, Math.floor(i / W)];
  return inFace(x, y) ? 3 : isOldHair(x, y) ? 1 : 0;
});
const landmarks = Array.from({ length: 478 }, (_, i) => ({ x: 200 + 88 * Math.cos(i), y: 300 + 122 * Math.sin(i) }));
landmarks[468] = { x: 160, y: 280 };
landmarks[473] = { x: 240, y: 280 };

const at = (image: Pixels, x: number, y: number) => [...image.data.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];
const near = (a: number[], b: number[], limit: number) => assert.ok(a.every((v, c) => Math.abs(v - b[c]) <= limit), `${a} longe de ${b}`);

test("cada recorte tem os dois ficheiros e os pontos todos", () => {
  for (const [id, { points }] of Object.entries(pieces)) {
    assert.equal(points.length, 29, id);
    for (const file of [`${id}.webp`, `${id}-skin.webp`]) {
      assert.ok(existsSync(new URL(`../public/hair/${file}`, import.meta.url)), file);
    }
  }
});

test("alinha o recorte com a cara mesmo rodada e com outro tamanho", () => {
  const piece = findPiece("bob")!;
  const move = (x: number, y: number) => ({ x: 0.8 * x - 0.1 * y + 30, y: 0.1 * x + 0.8 * y - 12 });
  const moved = landmarks.map((p) => ({ ...p }));
  const order = [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
    468, 473, 468, 473, 33, 263,
  ];
  piece.points.forEach(([x, y], i) => (moved[order[i]] = move(x * 768, y * 1152)));
  placePiece(piece, 768, 1152, moved).forEach((v, i) => assert.ok(Math.abs(v - [0.8, 0.1, -0.1, 0.8, 30, -12][i]) < 0.01));
});

test("troca o cabelo e deixa a cara e o fundo como estavam", () => {
  const head = readHead(photo, classes, landmarks)!;
  const onTop = (x: number, y: number) => y > 150 && y < 200 && x > 140 && x < 260;
  const hair = paint((x, y) => (onTop(x, y) ? [120, 80, 40, 255] : [0, 0, 0, 0]));
  const none = paint(() => [0, 0, 0, 255]);
  const mean = [0.299 * 120 + 0.587 * 80 + 0.114 * 40, -0.168736 * 120 - 0.331264 * 80 + 20, 60 - 0.418688 * 80 - 0.081312 * 40];
  const { image, invented } = fitHair(head, { points: [], mean, spread: [0, 0, 0] }, hair, none);
  assert.deepEqual(at(image, 160, 280), [0, 255, 0]);
  assert.deepEqual(at(image, 20, 580), WALL);
  near(at(image, 200, 175), [40, 30, 30], 3); // o corte fica com a cor do cabelo da pessoa
  near(at(image, 90, 380), WALL, 12); // onde só havia cabelo antigo passa a haver fundo
  assert.ok(invented > 1);
});

test("mantém a pele original junto ao cabelo e dá textura à que inventa", () => {
  // Testa sombreada para os lados e com poros, como numa fotografia real.
  const shade = (x: number, y: number) => (1 - 0.18 * Math.abs(x - 200) / 90) * ((x * 7 + y * 13) % 5 < 2 ? 0.95 : 1);
  const real = paint((x, y) =>
    [...(isEye(x, y) ? [0, 255, 0] : inFace(x, y) ? SKIN.map((v) => v * shade(x, y)) : isOldHair(x, y) ? [40, 30, 30] : WALL), 255],
  );
  const bald = paint(() => [0, 0, 0, 0]);
  const skin = paint((x, y) => (inFace(x, y, 40) ? [255, 255, 255, 255] : [0, 0, 0, 255]));
  const { image } = fitHair(readHead(real, classes, landmarks)!, findPiece("bob")!, bald, skin);
  for (const [x, y] of [[200, 200], [140, 230], [260, 230]]) near(at(image, x, y), at(real, x, y), 2);
  const row = Array.from({ length: 40 }, (_, k) => at(image, 180 + k, 155)[1]);
  const mean = row.reduce((sum, v) => sum + v, 0) / row.length;
  assert.ok(row.some((v) => Math.abs(v - mean) > 1.5), "a pele inventada ficou lisa");
});

test("recusa fotografias sem cara ou com a cara pequena demais", () => {
  assert.equal(readHead(photo, classes, []), null);
  assert.equal(readHead(photo, classes, landmarks.map((p) => ({ x: p.x / 4, y: p.y / 4 }))), null);
});
