/**
 * Isola o cabelo de uma fotografia de exemplo. Só passam píxeis reconhecidos como cabelo e uma margem fina à volta;
 * o resto é trocado por formas lisas, que mostram à IA até onde chega o cabelo sem mostrar a pessoa.
 */
import { FACE_SKIN, HAIR, LANDMARKS, LEFT_IRIS, type Pixels, type Point, RIGHT_IRIS, blur, hull, insideHull } from "./face-mask.ts";

export type Box = { left: number; top: number; width: number; height: number };

/** Restantes classes do modelo selfie_multiclass_256x256. */
const BACKGROUND = 0;
const BODY_SKIN = 2;
/** Cores longe das do cabelo, para o contorno se ver bem com qualquer tom. */
const BACKDROP = [150, 190, 214];
const HEAD = [222, 196, 180];
const CLOTHES = [66, 92, 130];
/** Parte mínima da fotografia que tem de ser cabelo. */
const MIN_HAIR = 0.002;

/** Zona da cabeça, com folga para se ver o comprimento, ou null se quase não houver cabelo. */
export function hairBox(classes: Uint8Array, width: number, height: number): Box | null {
  const columns = new Uint32Array(width);
  const rows = new Uint32Array(height);
  let hair = 0;
  let total = 0;
  for (let i = 0; i < classes.length; i++) {
    if (classes[i] === HAIR) hair++;
    else if (classes[i] !== FACE_SKIN) continue;
    total++;
    columns[i % width]++;
    rows[Math.floor(i / width)]++;
  }
  if (hair < classes.length * MIN_HAIR) return null;
  // Ignora os extremos, para uma mancha solta não alargar a zona.
  const range = (counts: Uint32Array) => {
    const skip = total * 0.005;
    let start = 0;
    let end = counts.length - 1;
    for (let sum = counts[start]; sum < skip; sum += counts[start]) start++;
    for (let sum = counts[end]; sum < skip; sum += counts[end]) end--;
    return [start, end + 1];
  };
  const [x0, x1] = range(columns);
  const [y0, y1] = range(rows);
  const margin = Math.max(x1 - x0, y1 - y0) * 0.15;
  const left = Math.max(0, Math.floor(x0 - margin));
  const top = Math.max(0, Math.floor(y0 - margin));
  return {
    left,
    top,
    width: Math.min(width, Math.ceil(x1 + margin)) - left,
    height: Math.min(height, Math.ceil(y1 + margin)) - top,
  };
}

/** `face` são os pontos da cara; faltam quando a pessoa está de costas ou muito de lado. */
export function isolateHair(photo: Pixels, classes: Uint8Array, face?: Point[]): Pixels {
  const { data, width, height } = photo;
  const isBeard = face ? beardFinder(face) : () => false;
  const hair = new Float32Array(classes.length);
  for (let i = 0; i < hair.length; i++) {
    if (classes[i] === HAIR && !isBeard(i % width, Math.floor(i / width))) hair[i] = 1;
  }
  const soft = blur(hair, width, height, Math.max(1, Math.max(width, height) / 400));
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < hair.length; i++) {
    const kind = classes[i];
    const flat = kind === BACKGROUND ? BACKDROP : kind === HAIR || kind === FACE_SKIN || kind === BODY_SKIN ? HEAD : CLOTHES;
    // A margem apanha os fios soltos, mas nunca entra na cara: aí só passa o que é mesmo cabelo.
    const strict = kind === FACE_SKIN || (kind === HAIR && !hair[i]);
    const share = strict ? 0 : Math.max(hair[i], Math.min(1, soft[i] * 2));
    for (let c = 0; c < 3; c++) out[i * 4 + c] = data[i * 4 + c] * share + flat[c] * (1 - share);
    out[i * 4 + 3] = 255;
  }
  return { data: out, width, height };
}

/** O modelo também chama cabelo à barba: é o que está dentro do contorno da cara, abaixo do nariz. */
function beardFinder(face: Point[]): (x: number, y: number) => boolean {
  if (face.length < LANDMARKS) return () => false;
  const right = face[RIGHT_IRIS];
  const left = face[LEFT_IRIS];
  const eyes = Math.hypot(left.x - right.x, left.y - right.y);
  const outline = hull(face);
  return (x, y) => {
    const down = (-(x - right.x) * (left.y - right.y) + (y - right.y) * (left.x - right.x)) / (eyes * eyes);
    return down > 0.5 && insideHull(outline, x, y);
  };
}
