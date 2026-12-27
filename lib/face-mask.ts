/**
 * Tapa a cara antes de a fotografia sair do dispositivo e repõe-na no resultado.
 *
 * A cara é trocada por uma forma lisa de cor única. A IA mantém essa forma, e por isso ela serve depois
 * de "chroma key": onde ainda se vê a cor lisa volta a cara original, e onde há cabelo fica o cabelo novo.
 */
export type Plane = Float32Array<ArrayBuffer>;
export type Point = { x: number; y: number };
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

/** Classes do modelo selfie_multiclass_256x256. */
export const HAIR = 1;
export const FACE_SKIN = 3;
export const ACCESSORIES = 5;
/** Pontos do modelo face_landmarker: centro das íris e ponta do queixo. */
export const RIGHT_IRIS = 468;
export const LEFT_IRIS = 473;
const CHIN = 152;
export const LANDMARKS = 478;
/** Distância entre os olhos, em píxeis, para a qual as margens foram afinadas. */
export const REFERENCE_EYES = 225;
const MAX_FOREHEAD_HAIR = 0.4;

export type HiddenFace = {
  /** A fotografia com a cara tapada: a única versão que pode ser enviada. */
  covered: Pixels;
  left: number;
  top: number;
  width: number;
  height: number;
  unit: number;
  original: Plane[];
  /** O original sem o cabelo antigo encostado à cara. */
  plate: Plane[];
  /** Distância à cara: positiva fora, negativa dentro. */
  faceDistance: Plane;
  cover: Uint8Array;
  /** Altura na cara: 0 nos olhos, 1 uma distância entre os olhos abaixo. */
  down: Plane;
};

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

/** Distância aproximada de cada píxel ao píxel marcado mais próximo; `nearest` recebe o índice desse píxel. */
export function distanceTo(marked: ArrayLike<number>, width: number, height: number, nearest?: Int32Array): Plane {
  const d = new Float32Array(width * height);
  for (let i = 0; i < d.length; i++) {
    d[i] = marked[i] ? 0 : 1e6;
    if (nearest) nearest[i] = i;
  }
  const near = (i: number, j: number, step: number) => {
    if (d[j] + step >= d[i]) return;
    d[i] = d[j] + step;
    if (nearest) nearest[i] = nearest[j];
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (x) near(i, i - 1, 1);
      if (y) {
        near(i, i - width, 1);
        if (x) near(i, i - width - 1, Math.SQRT2);
        if (x < width - 1) near(i, i - width + 1, Math.SQRT2);
      }
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (x < width - 1) near(i, i + 1, 1);
      if (y < height - 1) {
        near(i, i + width, 1);
        if (x) near(i, i + width - 1, Math.SQRT2);
        if (x < width - 1) near(i, i + width + 1, Math.SQRT2);
      }
    }
  }
  return d;
}

/** Desfoque quase gaussiano: três médias móveis em cada direcção. */
export function blur(source: Plane, width: number, height: number, sigma: number): Plane {
  const radius = Math.max(1, Math.round(sigma));
  const size = 2 * radius + 1;
  let from = source;
  let to = new Float32Array(source.length);
  const pass = (lines: number, length: number, lineStep: number, step: number) => {
    for (let line = 0; line < lines; line++) {
      const start = line * lineStep;
      const at = (k: number) => from[start + Math.min(length - 1, Math.max(0, k)) * step];
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += at(k);
      for (let k = 0; k < length; k++) {
        to[start + k * step] = sum / size;
        sum += at(k + radius + 1) - at(k - radius);
      }
    }
    const done = to;
    to = from === source ? new Float32Array(source.length) : from;
    from = done;
  };
  for (let round = 0; round < 3; round++) {
    pass(height, width, width, 1);
    pass(width, height, 1, width);
  }
  return from;
}

const SCALE = 4;

/** Média ponderada de cada bloco de 4x4 píxeis, já multiplicada pelo peso. */
function shrink(values: Plane | null, weight: Plane, width: number, height: number): Plane {
  const w = Math.ceil(width / SCALE);
  const out = new Float32Array(w * Math.ceil(height / SCALE));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (weight[i]) out[Math.floor(y / SCALE) * w + Math.floor(x / SCALE)] += weight[i] * (values ? values[i] : 1);
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= SCALE * SCALE;
  return out;
}

function enlarge(small: Plane, width: number, height: number): Plane {
  const w = Math.ceil(width / SCALE);
  const h = Math.ceil(height / SCALE);
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const sy = Math.max(0, Math.min(h - 1, (y + 0.5) / SCALE - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(h - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < width; x++) {
      const sx = Math.max(0, Math.min(w - 1, (x + 0.5) / SCALE - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(w - 1, x0 + 1);
      const fx = sx - x0;
      const above = small[y0 * w + x0] * (1 - fx) + small[y0 * w + x1] * fx;
      const below = small[y1 * w + x0] * (1 - fx) + small[y1 * w + x1] * fx;
      out[y * width + x] = above * (1 - fy) + below * fy;
    }
  }
  return out;
}

/** Espalha os valores conhecidos (peso > 0) pelos vizinhos; os alcances maiores só contam onde faltam os menores. */
export function spread(values: Plane[], weight: Plane, width: number, height: number, reach: number[]): Plane[] {
  const w = Math.ceil(width / SCALE);
  const h = Math.ceil(height / SCALE);
  const mix = (small: Plane) => {
    const total = new Float32Array(small.length);
    reach.forEach((sigma, level) => {
      const wide = blur(small, w, h, sigma / SCALE);
      const gain = 0.02 ** level;
      for (let i = 0; i < total.length; i++) total[i] += wide[i] * gain;
    });
    return total;
  };
  const weights = mix(shrink(null, weight, width, height));
  return values.map((plane) => {
    const sum = mix(shrink(plane, weight, width, height));
    for (let i = 0; i < sum.length; i++) sum[i] /= weights[i] + 1e-9;
    return enlarge(sum, width, height);
  });
}

function median(values: number[]): number {
  return values.sort((a, b) => a - b)[values.length >> 1];
}

/** Contorno convexo de um conjunto de pontos. */
export function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Point[]) => {
    const line: Point[] = [];
    for (const p of list) {
      while (line.length > 1) {
        const [a, b] = line.slice(-2);
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        line.pop();
      }
      line.push(p);
    }
    return line.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

export const insideHull = (outline: Point[], x: number, y: number) =>
  outline.every((a, i) => {
    const b = outline[(i + 1) % outline.length];
    return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
  });

/**
 * Devolve null quando não há garantia de que a cara fique toda tapada, e "hair" quando o cabelo esconde tanto da
 * testa que não há pele para mostrar por baixo de outro corte.
 */
export function hideFace(photo: Pixels, classes: Uint8Array, landmarks: Point[]): HiddenFace | "hair" | null {
  const { width: W, height: H, data } = photo;
  if (classes.length !== W * H || landmarks.length < LANDMARKS) return null;
  const right = landmarks[RIGHT_IRIS];
  const left = landmarks[LEFT_IRIS];
  const eyes = Math.hypot(left.x - right.x, left.y - right.y);
  if (eyes < 40) return null;
  const unit = eyes / REFERENCE_EYES;
  const middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
  // Perpendicular aos olhos, para funcionar com a cabeça inclinada.
  const axis = { x: -(left.y - right.y) / eyes, y: (left.x - right.x) / eyes };
  const heightOf = (x: number, y: number) => ((x - middle.x) * axis.x + (y - middle.y) * axis.y) / eyes;
  const chin = heightOf(landmarks[CHIN].x, landmarks[CHIN].y);
  if (chin < 0.5) return null;

  // Conta tudo o que está dentro do contorno da cara, mesmo que esteja por baixo de uma franja ou da barba.
  const outline = hull(landmarks);
  const face = new Uint8Array(W * H);
  let [minX, maxX, minY, maxY] = [W, 0, H, 0];
  let [forehead, foreheadHair] = [0, 0];
  const bounds = outline.reduce(
    (b, p) => ({ x0: Math.min(b.x0, p.x), x1: Math.max(b.x1, p.x), y0: Math.min(b.y0, p.y), y1: Math.max(b.y1, p.y) }),
    { x0: W, x1: 0, y0: H, y1: 0 },
  );
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const kind = classes[i];
      const inside =
        x >= bounds.x0 && x <= bounds.x1 && y >= bounds.y0 && y <= bounds.y1 &&
        insideHull(outline, x, y);
      if (inside && heightOf(x, y) < -0.3) {
        forehead++;
        if (kind === HAIR) foreheadHair++;
      }
      const close = Math.hypot(x - middle.x, y - middle.y) < eyes * 3.5;
      if (inside || (close && (kind === FACE_SKIN || kind === ACCESSORIES))) {
        face[i] = 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (foreheadHair > forehead * MAX_FOREHEAD_HAIR) return "hair";
  const margin = Math.round(90 * unit);
  const l = Math.max(0, minX - margin);
  const t = Math.max(0, minY - margin);
  const w = Math.min(W, maxX + margin) - l;
  const h = Math.min(H, maxY + margin) - t;
  const n = w * h;

  const original = [0, 1, 2].map(() => new Float32Array(n));
  const kinds = new Uint8Array(n);
  const mask = new Uint8Array(n);
  const down = new Float32Array(n);
  const enclosed = new Uint8Array(n);
  const skin: number[][] = [[], [], []];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const j = (y + t) * W + x + l;
      kinds[i] = classes[j];
      mask[i] = face[j];
      down[i] = heightOf(x + l, y + t);
      enclosed[i] = insideHull(outline, x + l, y + t) ? 1 : 0;
      const tone = kinds[i] === FACE_SKIN && down[i] > -0.6 && down[i] < 0.4 && enclosed[i];
      for (let c = 0; c < 3; c++) {
        original[c][i] = data[j * 4 + c];
        if (tone && (x + y) % 3 === 0) skin[c].push(data[j * 4 + c]);
      }
    }
  }
  if (skin[0].length < 200) return null;
  const tone = skin.map(median);

  const outside = distanceTo(mask, w, h);
  const inside = distanceTo(mask.map((v) => 1 - v), w, h);
  const faceDistance = outside.map((d, i) => d - inside[i]);
  // Margem maior para baixo, por causa das pontas da barba. O desfoque simplifica o contorno.
  const rough = faceDistance.map((d, i) =>
    d <= (down[i] < 0.1 ? 8 : down[i] < chin - 0.5 ? 20 : 34) * unit ? 1 : 0,
  );
  const smooth = blur(rough, w, h, 8 * unit);
  const cover = new Uint8Array(n);
  for (let i = 0; i < n; i++) cover[i] = smooth[i] > 0.45 || faceDistance[i] <= 4 * unit ? 1 : 0;

  const covered = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (cover[y * w + x]) for (let c = 0; c < 3; c++) covered[((y + t) * W + x + l) * 4 + c] = tone[c];
    }
  }

  // Cabelo antigo junto à cara, sem contar a barba, trocado por pele vizinha.
  const oldHair = kinds.map((kind, i) => (kind === HAIR && !(enclosed[i] && down[i] > 0.5) ? 1 : 0));
  const hairDistance = distanceTo(oldHair, w, h);
  const clean = new Float32Array(n);
  const removed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const reach = down[i] < 0 ? 16 : down[i] < 0.5 ? 8 : 0;
    if (hairDistance[i] <= reach * unit && kinds[i] !== ACCESSORIES) removed[i] = 1;
    else if (kinds[i] === FACE_SKIN && faceDistance[i] < -6 * unit && hairDistance[i] > 18 * unit) {
      clean[i] = down[i] < -0.2 ? 1 : down[i] > 0.25 && down[i] < 0.5 ? 0.01 : 0;
    }
  }
  const extended = spread(original, clean, w, h, [16 * unit, 48 * unit, 160 * unit]);
  const change = blur(removed, w, h, 4 * unit);
  const plate = original.map((plane, c) => plane.map((v, i) => v * (1 - change[i]) + extended[c][i] * change[i]));

  return {
    covered: { data: covered, width: W, height: H },
    left: l, top: t, width: w, height: h,
    unit, original, plate, faceDistance, cover, down,
  };
}

/** Devolve null quando a IA não manteve a forma lisa e a cara não pode ser reposta. */
export function restoreFace(hidden: HiddenFace, result: Pixels): Pixels | null {
  const { left, top, width: w, height: h, unit, original, plate, faceDistance, cover, down } = hidden;
  if (result.width !== hidden.covered.width || result.height !== hidden.covered.height) return null;
  const n = w * h;
  const generated = [0, 1, 2].map(() => new Float32Array(n));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = ((y + top) * result.width + x + left) * 4;
      for (let c = 0; c < 3; c++) generated[c][y * w + x] = result.data[j + c];
    }
  }
  const [r, g, b] = generated;

  // A IA altera ligeiramente a cor lisa: mede-a no centro da cara.
  const samples: number[][] = [[], [], []];
  for (let i = 0; i < n; i += 5) {
    if (faceDistance[i] < -40 * unit && down[i] > 0) for (let c = 0; c < 3; c++) samples[c].push(generated[c][i]);
  }
  if (!samples[0].length) return null;
  const key = samples.map(median);

  const coverDistance = distanceTo(cover, w, h);
  const flat = new Uint8Array(n);
  let kept = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const off = Math.hypot(r[i] - key[0], g[i] - key[1], b[i] - key[2]);
    if (coverDistance[i] <= 12 * unit && off < 22) flat[i] = 1;
    if (down[i] > 0 && faceDistance[i] < -20 * unit) {
      total++;
      kept += flat[i];
    }
  }
  if (kept < total * 0.6) return null;
  const flatDistance = distanceTo(flat, w, h);
  const flatDepth = distanceTo(flat.map((v) => 1 - v), w, h);

  // Quanto de cada píxel é cor lisa, comparando-a com a cor do que está à volta.
  const known = flatDistance.map((d) => (d > 5 * unit ? 1 : 0));
  const around = spread(generated, known, w, h, [6 * unit, 20 * unit, 60 * unit]);
  const share = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (flatDepth[i] > 2) share[i] = 1;
    else if (flatDistance[i] <= 9 * unit) {
      let dot = 0;
      let length = 1;
      for (let c = 0; c < 3; c++) {
        const v = key[c] - around[c][i];
        dot += (generated[c][i] - around[c][i]) * v;
        length += v * v;
      }
      share[i] = clamp01((dot / length - 0.08) / 0.84);
    }
  }

  // Abaixo dos olhos a forma é maior do que a cara. O que sobra à volta é preenchido com o fundo da própria
  // fotografia, onde a IA não o mudou, ou com o cabelo novo.
  // Reflecte o que está logo a seguir à margem da forma, para o cabelo continuar com madeixas e não com um borrão.
  const nearest = new Int32Array(n);
  distanceTo(known, w, h, nearest);
  const mirror = new Int32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const px = nearest[i] % w;
      const py = Math.floor(nearest[i] / w);
      const mx = Math.min(w - 1, Math.max(0, Math.round(px + (px - x) * 0.35)));
      const my = Math.min(h - 1, Math.max(0, Math.round(py + (py - y) * 0.35)));
      const j = my * w + mx;
      mirror[i] = known[j] ? j : nearest[i];
    }
  }

  const off = flatDistance.map((d) => (d > 6 * unit ? 1 : 0));
  const difference = new Float32Array(n);
  const soft = [...generated, ...original].map((plane) => blur(plane, w, h, 3));
  for (let i = 0; i < n; i++) {
    difference[i] = Math.hypot(soft[0][i] - soft[3][i], soft[1][i] - soft[4][i], soft[2][i] - soft[5][i]) < 34 ? 1 : 0;
  }
  const [same] = spread([difference], off, w, h, [14 * unit, 60 * unit]);

  // Onde o ponto reflectido é fundo que a IA não mudou, o que falta é o fundo da fotografia, e não outra cópia do cabelo.
  const background = blur(new Float32Array(n).map((_, i) => difference[mirror[i]]), w, h, 2);
  const filled = generated.map((plane) => blur(plane.map((_, i) => plane[mirror[i]]), w, h, 1));

  const data = new Uint8ClampedArray(result.data);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const j = ((y + top) * result.width + x + left) * 4;
      const unchanged = clamp01((same[i] - 0.65) / 0.2);
      const keep = Math.max(unchanged, background[i]);
      const loose = clamp01((3 * unit + 4 - faceDistance[i]) / 8);
      const tight = clamp01((5 - 6 * unit - faceDistance[i]) / 10);
      const own = loose * unchanged + tight * (1 - unchanged);
      // Acima dos olhos só conta o que está fora da cara, para não mexer nas têmporas nem na linha do cabelo.
      const level = Math.max(
        clamp01(down[i] / 0.25),
        clamp01((down[i] + 0.3) / 0.2) * clamp01(faceDistance[i] / (3 * unit)),
      );
      const edge = clamp01((9 * unit - flatDistance[i]) / 3) * level * clamp01((faceDistance[i] + 15 * unit) / 4);
      for (let c = 0; c < 3; c++) {
        const front = generated[c][i] + share[i] * (plate[c][i] - key[c]);
        const back = original[c][i] * keep + filled[c][i] * (1 - keep);
        const side = original[c][i] * own + back * (1 - own);
        data[j + c] = front * (1 - edge) + side * edge;
      }
    }
  }
  return { data, width: result.width, height: result.height };
}
