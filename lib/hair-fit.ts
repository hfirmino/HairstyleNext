/**
 * Encaixa um cabelo já pronto na fotografia, sem IA e sem enviar nada: tira o cabelo actual, alinha o recorte do
 * corte pelos pontos da cara e dá-lhe a cor do cabelo da pessoa.
 */
import {
  ACCESSORIES, FACE_SKIN, HAIR, LANDMARKS, LEFT_IRIS, type Pixels, type Plane, type Point, REFERENCE_EYES, RIGHT_IRIS,
  blur, distanceTo, hull, insideHull, spread,
} from "./face-mask.ts";
import pieces from "./hair-pieces.json" with { type: "json" };

/** Pontos do recorte em `POINTS`, de 0 a 1, e média e desvio da cor do cabelo em luminância e crominância. */
export type Piece = { points: number[][]; mean: number[]; spread: number[] };
/** Transformação no formato de `CanvasRenderingContext2D.setTransform`. */
export type Transform = [a: number, b: number, c: number, d: number, e: number, f: number];

/** Contorno da cara e olhos; as íris contam duas vezes. A ordem é a dos pontos em hair-pieces.json. */
const POINTS = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
  468, 473, 468, 473, 33, 263,
];
const EYEBROWS = [
  [70, 63, 105, 66, 107, 55, 65, 52, 53, 46],
  [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
];
const BACKGROUND = 0;
const CLOTHES = 4;

/** Só há recorte para os cortes que se vêem de frente. */
export const findPiece = (id: string): Piece | undefined => (pieces as Record<string, Piece>)[id];

export type Head = {
  photo: Pixels;
  landmarks: Point[];
  unit: number;
  /** Quanto de cada píxel era cabelo antigo e tem de ser trocado. */
  removed: Plane;
  /** Pele e fundo prolongados para onde estava o cabelo. */
  skin: Plane[];
  behind: Plane[];
  background: Plane;
  inFace: Uint8Array;
  /** Altura na cara: 0 nos olhos, 1 uma distância entre os olhos abaixo. */
  down: Plane;
  /** Cor do cabelo actual, ou null quando quase não há cabelo. */
  colour: { mean: number[]; spread: number[] } | null;
};

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

/** Luminância e crominância (YCbCr), para ajustar a cor sem misturar os canais. */
const toTone = (r: number, g: number, b: number) => [
  0.299 * r + 0.587 * g + 0.114 * b,
  -0.168736 * r - 0.331264 * g + 0.5 * b,
  0.5 * r - 0.418688 * g - 0.081312 * b,
];

/**
 * Poros e grão da pele, em relação à cor média, para a pele prolongada não ficar lisa. Sobrepõe, em posições e com
 * sinais ao acaso, bocados pequenos da pele à vista: fica com a mesma textura sem se notar repetição.
 */
function skinTexture(light: Plane, known: Plane, W: number, H: number, unit: number): Plane {
  const total = new Float32Array(W * H);
  const smooth = blur(light, W, H, 5 * unit);
  const detail = light.map((v, i) => v / (smooth[i] + 1) - 1);
  const side = Math.max(8, Math.round(28 * unit));
  const patches: { start: number; energy: number }[] = [];
  const isKnown = (start: number) => {
    for (let v = 0; v < side; v++) for (let u = 0; u < side; u++) if (!known[start + v * W + u]) return false;
    return true;
  };
  for (let y = 0; y + side < H; y += side >> 1) {
    for (let x = 0; x + side < W; x += side >> 1) {
      const start = y * W + x;
      if (!isKnown(start)) continue;
      let energy = 0;
      for (let v = 0; v < side; v++) for (let u = 0; u < side; u++) energy += detail[start + v * W + u] ** 2;
      patches.push({ start, energy });
    }
  }
  if (!patches.length) return total;
  // Nem os mais lisos, que podem estar desfocados, nem os que têm rugas ou sinais.
  patches.sort((a, b) => a.energy - b.energy);
  const usable = patches.slice(Math.floor(patches.length * 0.2), Math.floor(patches.length * 0.6) + 1);

  // Sempre a mesma sequência, para o mesmo corte dar sempre a mesma imagem.
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const window = Float32Array.from({ length: side }, (_, k) => Math.sin((Math.PI * (k + 0.5)) / side) ** 2);
  const power = new Float32Array(W * H);
  const step = Math.max(2, side >> 2);
  for (let y = -side; y < H; y += step) {
    for (let x = -side; x < W; x += step) {
      const { start } = usable[Math.floor(random() * usable.length)];
      const sign = random() < 0.5 ? -1 : 1;
      const left = x + Math.floor(random() * step);
      const top = y + Math.floor(random() * step);
      for (let v = Math.max(0, -top); v < side && top + v < H; v++) {
        for (let u = Math.max(0, -left); u < side && left + u < W; u++) {
          const i = (top + v) * W + left + u;
          const w = window[u] * window[v];
          total[i] += sign * w * detail[start + v * W + u];
          power[i] += w * w;
        }
      }
    }
  }
  for (let i = 0; i < total.length; i++) if (power[i]) total[i] /= Math.sqrt(power[i]);
  return total;
}

/** Prepara a fotografia uma vez, para depois experimentar vários cortes. Devolve null se a cara for pequena demais. */
export function readHead(photo: Pixels, classes: Uint8Array, landmarks: Point[]): Head | null {
  const { width: W, height: H, data } = photo;
  const n = W * H;
  if (classes.length !== n || landmarks.length < LANDMARKS) return null;
  const right = landmarks[RIGHT_IRIS];
  const left = landmarks[LEFT_IRIS];
  const eyes = Math.hypot(left.x - right.x, left.y - right.y);
  if (eyes < 40) return null;
  const unit = eyes / REFERENCE_EYES;
  const middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
  const axis = { x: -(left.y - right.y) / eyes, y: (left.x - right.x) / eyes };

  const outline = hull(landmarks);
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const inFace = new Uint8Array(n);
  const down = new Float32Array(n);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      down[i] = ((x - middle.x) * axis.x + (y - middle.y) * axis.y) / eyes;
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && insideHull(outline, x, y)) inFace[i] = 1;
    }
  }

  // A barba fica: só conta como cabelo o que está fora da cara ou acima da boca.
  const hair = classes.map((kind, i) => (kind === HAIR && !(inFace[i] && down[i] > 0.4) ? 1 : 0));
  const hairDistance = distanceTo(hair, W, H);
  const colours = [0, 1, 2].map((c) => new Float32Array(n).map((_, i) => data[i * 4 + c]));
  const reach = [12 * unit, 45 * unit, 160 * unit, 500 * unit];

  // A cor mede-se no interior do cabelo, porque as pontas já misturam o fundo.
  const hairDepth = distanceTo(hair.map((v) => 1 - v), W, H);
  const sum = [0, 0, 0];
  const squares = [0, 0, 0];
  const hairColour = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (hairDepth[i] <= 6 * unit) continue;
    count++;
    for (let c = 0; c < 3; c++) hairColour[c] += data[i * 4 + c];
    toTone(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]).forEach((v, c) => {
      sum[c] += v;
      squares[c] += v * v;
    });
  }
  const mean = sum.map((v) => v / count);

  // Pele que serve de referência: sem os olhos nem as sobrancelhas, que manchariam a testa.
  const eyebrow = new Uint8Array(n);
  for (const points of EYEBROWS) {
    const shape = hull(points.map((index) => landmarks[index]));
    for (let i = 0; i < n; i++) if (inFace[i] && Math.abs(down[i]) < 1 && insideHull(shape, i % W, Math.floor(i / W))) eyebrow[i] = 1;
  }
  const eyebrowDistance = distanceTo(eyebrow, W, H);
  const isPlainSkin = (i: number) =>
    classes[i] === FACE_SKIN && down[i] < 0.5 && Math.abs(down[i]) > 0.25 && eyebrowDistance[i] > 12 * unit;

  // Junto ao cabelo só sai a pele que tem madeixas por cima, ou seja, a que puxa para a cor do cabelo. O resto da
  // pele fica como está, com a luz e os poros que tem na fotografia.
  const clear = new Float32Array(n).map((_, i) => (isPlainSkin(i) && hairDistance[i] > 16 * unit ? 1 : 0));
  const expected = spread(colours, clear, W, H, [20 * unit, 60 * unit, 200 * unit, 500 * unit]);
  const strands = classes.map((kind, i) => {
    if (kind !== FACE_SKIN || !count || eyebrowDistance[i] <= 2 * unit) return 0;
    if (hairDistance[i] > (down[i] < -0.3 ? 50 : 16) * unit) return 0;
    let dot = 0;
    let length = 400;
    for (let c = 0; c < 3; c++) {
      const v = hairColour[c] / count - expected[c][i];
      dot += (colours[c][i] - expected[c][i]) * v;
      length += v * v;
    }
    return dot / length > 0.12 ? 1 : 0;
  });
  const strandDistance = distanceTo(strands, W, H);
  const old = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if ((inFace[i] && down[i] > 0.4) || classes[i] === ACCESSORIES) continue;
    const margin = classes[i] === FACE_SKIN ? 5 : 16;
    if (hairDistance[i] <= margin * unit || strandDistance[i] <= 4 * unit) old[i] = 1;
  }

  const skinWeight = new Float32Array(n);
  const behindWeight = new Float32Array(n);
  const skinDepth = distanceTo(classes.map((_, i) => (isPlainSkin(i) && !old[i] ? 0 : 1)), W, H);
  const notBehind = classes.map((kind, i) => ((kind === BACKGROUND || kind === CLOTHES) && !old[i] ? 0 : 1));
  const behindDepth = distanceTo(notBehind, W, H);
  for (let i = 0; i < n; i++) {
    if (skinDepth[i] > 3) skinWeight[i] = 1;
    if (behindDepth[i] > 6 * unit) behindWeight[i] = 1;
  }
  const texture = skinTexture(colours[1], skinWeight, W, H, unit);
  // Alcances próximos uns dos outros, para a luz da testa se prolongar sem degraus.
  const steps = [12, 24, 48, 96, 192, 384, 768].map((size) => size * unit);
  const skin = spread(colours, skinWeight, W, H, steps).map((plane) => plane.map((v, i) => v * (1 + 0.8 * texture[i])));

  return {
    photo, landmarks, unit, inFace, down,
    removed: blur(old, W, H, 3 * unit),
    skin,
    behind: spread(colours, behindWeight, W, H, reach),
    background: blur(new Float32Array(classes.map((kind) => (kind === BACKGROUND ? 1 : 0))), W, H, 2),
    colour: count > 500 * unit * unit
      ? { mean, spread: squares.map((v, c) => Math.sqrt(Math.max(0, v / count - mean[c] ** 2))) }
      : null,
  };
}

/** Leva o recorte, com as dimensões indicadas, para a cara da fotografia (mínimos quadrados). */
export function placePiece(piece: Piece, width: number, height: number, landmarks: Point[]): Transform {
  const from = piece.points.map(([x, y]) => ({ x: x * width, y: y * height }));
  const to = POINTS.map((index) => landmarks[index]);
  const average = (points: Point[]) => ({
    x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
  });
  const [f, t] = [average(from), average(to)];
  let [xx, xy, yy, ux, uy, vx, vy] = [0, 0, 0, 0, 0, 0, 0];
  from.forEach((p, i) => {
    const [x, y, u, v] = [p.x - f.x, p.y - f.y, to[i].x - t.x, to[i].y - t.y];
    xx += x * x;
    xy += x * y;
    yy += y * y;
    ux += u * x;
    uy += u * y;
    vx += v * x;
    vy += v * y;
  });
  const area = xx * yy - xy * xy;
  const a = (ux * yy - uy * xy) / area;
  const c = (uy * xx - ux * xy) / area;
  const b = (vx * yy - vy * xy) / area;
  const d = (vy * xx - vx * xy) / area;
  return [a, b, c, d, t.x - a * f.x - c * f.y, t.y - b * f.x - d * f.y];
}

/**
 * Junta o cabelo à fotografia. `hair` e `skin` são o recorte e a zona de pele do modelo, já alinhados com ela.
 * `invented` diz quanto do que estava por trás do cabelo antigo teve de ser inventado, em áreas de um quadrado
 * com o lado igual à distância entre os olhos.
 */
export function fitHair(head: Head, piece: Piece, hair: Pixels, skin: Pixels): { image: Pixels; invented: number } {
  const { photo, unit, removed, background, inFace, down, colour } = head;
  const { width: W, height: H } = photo;
  const n = W * H;
  const alpha = new Float32Array(n);
  const zone = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    alpha[i] = hair.data[i * 4 + 3] / 255;
    if (inFace[i] || (down[i] < 0.45 && alpha[i] + skin.data[i * 4] / 255 > 0.45)) zone[i] = 1;
  }
  const skinShare = blur(zone, W, H, 2);
  const halo = blur(alpha, W, H, 9 * unit);
  const gain = piece.spread.map((s, c) => (colour ? Math.min(1.5, Math.max(0.6, (colour.spread[c] + 1) / (s + 1))) : 1));
  const target = colour?.mean ?? piece.mean;

  const data = new Uint8ClampedArray(n * 4);
  let invented = 0;
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const a = alpha[i];
    const s = skinShare[i];
    const change = inFace[i] ? removed[i] : Math.max(removed[i], s * background[i]);
    const shade = 1 - 0.35 * clamp01(halo[i] - a);
    invented += removed[i] * (1 - s) * (1 - a);
    let strand = [0, 0, 0];
    if (a) {
      const [y, cb, cr] = toTone(hair.data[j], hair.data[j + 1], hair.data[j + 2])
        .map((v, c) => (v - piece.mean[c]) * gain[c] + target[c]);
      strand = [y + 1.402 * cr, y - 0.344136 * cb - 0.714136 * cr, y + 1.772 * cb];
    }
    for (let c = 0; c < 3; c++) {
      const under = head.behind[c][i] * (1 - s) + head.skin[c][i] * s;
      const clean = photo.data[j + c] * (1 - change) + under * change;
      data[j + c] = clean * shade * (1 - a) + Math.min(255, Math.max(0, strand[c])) * a;
    }
    data[j + 3] = 255;
  }
  return { image: { data, width: W, height: H }, invented: invented / (REFERENCE_EYES * unit) ** 2 };
}
