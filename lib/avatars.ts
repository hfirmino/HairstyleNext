/** Desenho do cabelo de cada corte. Grelha de 100x110, cabeça centrada em x=50. */
export type Hair = {
  /** Atrás do pescoço. */
  back?: string;
  /** À frente dos ombros, atrás da cabeça. */
  sides?: string;
  /** Sobre a testa. */
  front: string;
  /** Lados rapados ou em degradé. */
  fade?: string;
  /** Linhas que mostram o risco, as madeixas ou a direcção do penteado. */
  lines?: string;
  /** Linhas ao longo das quais se desenham caracóis. */
  curls?: string;
};

const mirror = (path: string) =>
  path.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x: string, y: string) => `${+(100 - Number(x)).toFixed(1)} ${y}`);
const both = (left: string) => `${left} ${mirror(left)}`;

const SHAVED = both("M29 50 C26 32 33 20 50 20 L50 31 C38 32 33 38 32.5 50Z");
/** Laterais curtas, para combinar com o que muda em cima. */
const SIDES = both("M29 50 C27 38 29 31 36 27 L38 33 C34 37 33 42 32.5 50Z");
const CENTRE_PART = both("M50 21 C33 19 26 34 27.5 60 L31.5 62 C32 46 38 36 50 28Z");

/** Cabelo solto até `end`, com `sway` de ondulação nas pontas de fora. */
function loose(end: number, half: number, sway: number): Pick<Hair, "back" | "sides"> {
  const steps = 4;
  const drop = (end - 40) / steps;
  let edge = "M44 22 C32 21 27 30 27 40";
  for (let i = 0; i < steps; i++) {
    const x = (k: number) => 27 - ((half - 23) * k) / steps;
    const y = 40 + drop * i;
    const push = i % 2 ? sway : -sway;
    edge += ` C${x(i + 0.3) + push} ${y + drop * 0.3} ${x(i + 0.7) + push} ${y + drop * 0.7} ${x(i + 1)} ${y + drop}`;
  }
  return {
    back: both(`M50 22 L30 40 L${50 - half + 3} ${end - 3} L50 ${end - 3}Z`),
    sides: both(`${edge} C${54 - half} ${end + 2} ${60 - half} ${end + 2} 38 ${end - 1} C37 ${end - 14} 36 70 31 56 L44 30Z`),
  };
}

export const HAIR: Record<string, Hair> = {
  "buzz-cut": { fade: SHAVED, front: "" },
  "crew-cut": { fade: SIDES, front: "M33 34 C32 22 40 18 50 18 C60 18 68 22 67 34 C60 30 40 30 33 34Z" },
  "side-part-fade": {
    fade: SIDES,
    front: "M33 36 C30 25 34 19 40 18 C52 11 71 16 70 36 C64 33 52 33 41 27 C38 29 35 32 33 36Z",
    lines: "M40 19 L40 27 M44 21 C52 19 60 21 65 28",
  },
  "classic-taper": {
    front: "M28.5 51 C25 29 33 18 41 17 C54 12 76 18 71.5 51 L67.5 51 C68 42 67 38 65 34 C56 34 48 32 41 27 C35 32 33 40 32.5 51Z",
    lines: "M41 18 L41 27 M46 20 C54 19 62 22 67 32",
  },
  "textured-crop": {
    fade: SIDES,
    front: "M32 38 C30 23 38 17 50 17 C62 17 70 23 68 38 L64 36 L61 39 L57 36 L53 39 L49 36 L45 39 L41 36 L37 39Z",
    lines: "M40 24 L38 31 M47 22 L46 30 M54 22 L55 30 M61 24 L63 31",
  },
  quiff: {
    fade: SIDES,
    front: "M33 34 C28 22 33 9 46 11 C54 6 73 11 70 25 C70 30 68 32 67 35 C62 29 42 28 33 34Z",
    lines: "M38 28 C37 20 41 15 47 15 M46 27 C46 20 51 15 58 15 M55 27 C57 21 61 18 65 19",
  },
  "slick-back-undercut": {
    fade: SIDES,
    front: "M32 35 C29 20 39 14 50 14 C61 14 71 20 68 35 C61 28 39 28 32 35Z",
    lines: "M39 28 C39 22 41 19 43 17 M46 27 C46 22 47 19 48 16 M54 27 C54 22 53 19 52 16 M61 28 C61 22 59 19 57 17",
  },
  curtains: {
    front: both("M50 20 C38 13 24 24 27 50 C28 54 31 55 32 52 C32 42 40 38 50 25Z"),
    lines: both("M48 22 C40 23 33 32 30 46"),
  },
  "bro-flow": {
    back: "M30 40 C24 56 27 72 34 76 L66 76 C73 72 76 56 70 40Z",
    front: both("M50 17 C32 13 22 30 25 58 C24 64 22 66 21 67 C27 68 32 63 31.5 54 C32 42 34 35 50 29Z"),
    lines: both("M46 19 C36 22 30 34 28 54"),
  },
  "medium-side-part": {
    front: "M27 54 C24 28 34 18 41 17 C58 11 76 22 73 54 L69 54 C69 44 68 38 65 35 C56 36 46 32 41 26 C36 32 32 42 31 54Z",
    lines: "M41 18 L41 26 M46 20 C56 19 66 25 69 42 M36 25 C31 32 30 40 29 48",
  },
  "mens-shag": {
    back: "M28 44 L23 60 L28 60 L25 74 L33 72 L36 80 L64 80 L67 72 L75 74 L72 60 L77 60 L72 44Z",
    front: "M25 56 L27 46 L22 44 C24 24 36 15 50 15 C64 15 76 24 78 44 L73 46 L75 56 L68 52 C68 46 67 42 65 39 L61 44 L57 38 L52 44 L47 38 L42 44 L36 39 C33 43 32 47 32 52Z",
    lines: "M38 22 L34 33 M46 19 L44 32 M55 19 L57 32 M63 23 L67 34",
  },
  "modern-mullet": {
    back: "M31 50 C28 66 24 78 20 86 C28 88 34 86 38 82 L62 82 C66 86 72 88 80 86 C76 78 72 66 69 50Z",
    front: "M29 50 C26 27 36 17 50 16 C64 17 74 27 71 50 L67.5 48 C67 42 66 39 64 36 L59 39 L55 34 L50 39 L45 34 L40 39 L36 36 C34 39 33 43 32.5 48Z",
    lines: "M41 22 L38 31 M50 20 L50 31 M59 22 L62 31",
  },
  "mens-shoulder": {
    ...loose(88, 27, 0.6),
    front: "M45 20 C30 18 26 36 28 62 L32 62 C32 46 36 36 45 28 C58 34 67 44 68 62 L72 62 C74 36 68 17 45 20Z",
    lines: "M45 21 L45 28 M40 25 C32 34 30 46 29 62 M52 23 C64 30 69 44 71 62",
  },
  "mens-long-waves": {
    ...loose(102, 30, 3),
    front: both("M50 18 C32 14 24 32 27 60 L31.5 60 C31 46 35 35 50 28Z"),
    lines: both("M46 21 C34 26 30 42 29 58 C26 68 31 76 27 88"),
  },
  "man-bun": {
    back: "M41 14 a9 9 0 1 0 18 0 a9 9 0 1 0 -18 0",
    front: both("M50 20 C34 20 27 32 29 50 L32.5 50 C33 40 38 32 50 31Z"),
    lines: "M36 36 C39 28 44 24 49 21 M64 36 C61 28 56 24 51 21 M50 30 L50 21 M45 12 C48 9 53 9 55 13",
  },
  "half-up-men": {
    back: "M43 14 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0",
    sides: loose(90, 27, 1.5).sides,
    front: both("M50 20 C32 20 24 34 25 62 L32 64 C32 44 38 33 50 31Z"),
    lines: `M37 35 C40 28 45 24 49 21 M63 35 C60 28 55 24 51 21 ${both("M29 46 C36 44 30 66 28 82")}`,
  },
  pixie: {
    front: "M29 54 C25 28 36 17 49 17 C64 16 74 28 71 54 L68 48 C68 42 67 39 65 36 C56 44 44 45 34 44 C33 47 33 50 32 53Z",
    lines: "M62 23 C56 32 46 38 37 40 M54 20 C48 28 41 33 34 36 M66 29 L68 40",
  },
  "long-pixie": {
    front: "M28 60 C22 30 34 16 52 16 C68 16 76 30 72 60 L68.5 56 C68 46 66 38 60 31 C54 42 44 52 34 58 C32 60 30 61 28 60Z",
    lines: "M58 21 C52 36 42 47 32 53 M50 20 C44 32 36 41 30 46 M64 27 C68 34 70 42 70 52",
  },
  bixie: {
    back: "M28 48 C24 62 28 74 38 78 L62 78 C72 74 76 62 72 48Z",
    front: "M25 66 C20 32 34 16 50 16 C66 16 80 32 75 66 L69 68 C70 56 69 46 62 34 C54 42 44 44 36 43 C32 50 31 58 31 68Z",
    lines: "M60 22 C54 32 44 38 36 39 M30 38 C27 48 28 56 28 64 M69 36 C73 46 73 56 72 64",
  },
  "french-bob": {
    back: "M27 46 L25 70 L75 70 L73 46Z",
    front: "M24 69 C22 30 32 17 50 17 C68 17 78 30 76 69 C73 71 70 71 67.5 69 C69 58 68 50 67 45 L33 45 C32 50 31 58 32.5 69 C30 71 27 71 24 69Z",
    lines: "M41 25 L40 43 M47 23 L47 43 M53 23 L53 43 M59 25 L60 43 M28 48 L27 66 M72 48 L73 66",
  },
  "short-layers": {
    front: "M28 58 C22 28 34 12 50 13 C68 12 78 28 72 58 L68.5 52 C68 44 66 38 62 34 C54 40 44 41 37 39 C33 44 32 50 31.5 56Z",
    lines: "M60 19 C54 28 46 34 38 35 M50 16 C44 22 37 28 33 34 M66 25 C70 32 71 40 70 48",
  },
  bob: {
    back: "M28 40 L24 78 L76 78 L72 40Z",
    front: both("M50 19 C32 17 25 32 24 78 C27 80 31 80 33.5 78 C31 62 31 44 50 28Z"),
    lines: `M50 19 L50 28 ${both("M45 23 C34 30 29 46 28 74")}`,
  },
  "wavy-lob": {
    ...loose(86, 27, 2.6),
    front: "M46 19 C28 17 24 36 27 62 L32 62 C31 46 36 36 46 28 C60 34 68 44 68 62 L73 62 C76 36 70 16 46 19Z",
    lines: "M46 20 L46 28 M40 25 C30 36 32 50 28 60 C25 68 30 74 27 82 M56 23 C70 34 67 50 72 60 C75 68 70 74 73 82",
  },
  shag: {
    ...loose(84, 26, 2),
    front: both("M50 17 C30 13 20 30 23 50 L20 58 L26 58 L23 68 L31 64 C31 54 34 49 41 45 C45 41 48 35 50 28Z"),
    lines: both("M47 20 C43 32 37 40 30 45 M40 21 C32 28 28 38 26 48"),
  },
  "curly-bob": {
    back: "M28 40 C18 56 22 74 34 78 L66 78 C78 74 82 56 72 40Z",
    front: both("M50 18 C32 16 24 32 25 60 L31 62 C31 48 35 38 50 32Z"),
    curls: both("M48 19 C32 15 21 32 23 54 C22 64 25 72 32 75 M46 28 C36 32 31 42 30 54 C28 62 29 66 31 68"),
  },
  "long-straight": {
    ...loose(103, 27, 0),
    front: CENTRE_PART,
    lines: `M50 21 L50 28 ${both("M45 24 C33 32 30 50 29 100 M33 66 L34 99")}`,
  },
  "long-waves": {
    ...loose(103, 30, 3),
    front: CENTRE_PART,
    lines: both("M45 23 C32 32 33 48 28 60 C24 70 31 78 27 88 C25 93 27 97 28 100"),
  },
  "long-curtain-bangs": {
    ...loose(103, 29, 1.5),
    front: both("M50 18 C30 14 23 34 27 62 L30 62 C32 58 37 54 39 47 C42 40 47 35 50 27Z"),
    lines: both("M48 21 C44 34 37 44 31 54 M33 64 C29 76 33 86 30 98"),
  },
  "long-curls": {
    ...loose(98, 30, 0),
    front: CENTRE_PART,
    curls: both("M48 20 C32 16 23 32 24 52 C20 66 20 82 22 96 M44 27 C34 34 30 46 30 58 C28 72 29 86 31 98"),
  },
  "high-ponytail": {
    back: "M43 24 C42 8 58 2 70 8 C88 16 86 52 84 84 C83 92 78 97 74 99 C75 70 74 38 60 26Z",
    front: both("M50 19 C34 19 27 31 29 48 L32 47 C33 38 38 31 50 30Z"),
    lines: "M37 35 C40 28 45 23 50 19 M63 35 C60 28 55 23 51 19 M50 29 L50 20 M64 10 C78 22 78 54 77 88",
  },
  "low-bun": {
    back: "M50 62 L66 62 C78 64 80 84 68 87 C62 89 56 86 50 84Z",
    front: both("M50 20 C32 19 26 34 28.5 56 L30 66 L31.5 56 C32 42 38 34 50 29Z"),
    lines: `M50 20 L50 29 ${both("M46 23 C36 28 31 38 30 50")} M64 68 C72 68 74 78 67 82 M62 73 C66 72 68 76 65 78`,
  },
};

export const hasAvatar = (id: string) => id in HAIR;
