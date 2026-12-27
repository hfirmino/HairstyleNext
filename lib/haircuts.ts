export type Gender = "homem" | "mulher";
export type Length = "curto" | "medio" | "comprido";

export type Age = "crianca" | "adulto" | "idoso";

export type Haircut = {
  id: string;
  name: string;
  detail: string;
  gender: Gender;
  length: Length;
  ages: Age[];
  /** Descrição em inglês enviada à IA. */
  prompt: string;
};

export const GENDERS: { id: Gender; name: string }[] = [
  { id: "homem", name: "Homem" },
  { id: "mulher", name: "Mulher" },
];

export const LENGTHS: { id: Length; name: string }[] = [
  { id: "curto", name: "Curto" },
  { id: "medio", name: "Médio" },
  { id: "comprido", name: "Comprido" },
];

/**
 * As fotografias de crianças nunca são enviadas: a OpenAI não aceita dados de menores de 13 anos sem retenção zero de
 * dados. Por isso, os cortes para crianças têm de ter um recorte em hair-pieces.json.
 */
export const AGES: { id: Age; name: string }[] = [
  { id: "crianca", name: "Criança" },
  { id: "adulto", name: "Adulto" },
  { id: "idoso", name: "Idoso" },
];

export const HAIRCUTS: Haircut[] = [
  {
    id: "buzz-cut",
    name: "Máquina curta",
    detail: "Muito curto, igual em toda a cabeça",
    gender: "homem",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a very short, even buzz cut, about 6 mm long all over",
  },
  {
    id: "crew-cut",
    name: "Militar clássico",
    detail: "Curto em cima, mais curto dos lados",
    gender: "homem",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a classic crew cut, about 2 cm long on top, slightly longer at the front, with short tapered sides",
  },
  {
    id: "side-part-fade",
    name: "Risco ao lado com fade",
    detail: "Penteado para o lado, com os lados em degradé",
    gender: "homem",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a classic side part, about 6 cm long on top and combed to the side, with a mid fade on the sides",
  },
  {
    id: "classic-taper",
    name: "Clássico à tesoura",
    detail: "Curto e discreto, sem lados rapados",
    gender: "homem",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a classic short men's scissor cut, about 4 cm long on top with a neat side part, and softly tapered sides without a skin fade",
  },
  {
    id: "textured-crop",
    name: "Crop com franja",
    detail: "Textura em cima e franja curta e direita",
    gender: "homem",
    length: "curto",
    ages: ["crianca", "adulto"],
    prompt:
      "a textured French crop with a short, blunt fringe on the forehead and a mid skin fade on the sides",
  },
  {
    id: "quiff",
    name: "Quiff",
    detail: "Volume à frente, penteado para cima",
    gender: "homem",
    length: "curto",
    ages: ["crianca", "adulto"],
    prompt:
      "a modern quiff, about 7 cm long on top and swept up and back with volume at the front, with short tapered sides",
  },
  {
    id: "slick-back-undercut",
    name: "Undercut para trás",
    detail: "Comprido em cima, lados rapados",
    gender: "homem",
    length: "curto",
    ages: ["adulto"],
    prompt:
      "a slicked-back undercut, about 10 cm long on top and combed straight back, with closely clipped sides and no fade",
  },
  {
    id: "curtains",
    name: "Cortina",
    detail: "Risco ao meio, a cair dos dois lados",
    gender: "homem",
    length: "medio",
    ages: ["crianca", "adulto"],
    prompt:
      "a men's curtain haircut with a centre part, the front falling to the cheekbones on both sides, and the ears partly covered",
  },
  {
    id: "bro-flow",
    name: "Para trás, natural",
    detail: "Pelas orelhas, penteado para trás",
    gender: "homem",
    length: "medio",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a medium-length men's flow haircut, covering the ears and swept back loosely with natural movement",
  },
  {
    id: "medium-side-part",
    name: "Médio com risco ao lado",
    detail: "Penteado, a tocar nas orelhas",
    gender: "homem",
    length: "medio",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a neat medium-length men's haircut with a side part, combed to the side and just touching the tops of the ears",
  },
  {
    id: "mens-shag",
    name: "Shaggy em camadas",
    detail: "Desalinhado, com camadas e franja",
    gender: "homem",
    length: "medio",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a medium-length men's shag with choppy layers, a loose fringe and messy texture, reaching the nape",
  },
  {
    id: "modern-mullet",
    name: "Mullet moderno",
    detail: "Curto à frente, comprido na nuca",
    gender: "homem",
    length: "medio",
    ages: ["adulto"],
    prompt:
      "a modern mullet, short and textured on top and at the sides, with longer hair at the nape reaching the collar",
  },
  {
    id: "mens-shoulder",
    name: "Pelos ombros",
    detail: "Solto, com risco ligeiramente ao lado",
    gender: "homem",
    length: "comprido",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "men's shoulder-length hair worn loose, with a slightly off-centre part and light layers",
  },
  {
    id: "mens-long-waves",
    name: "Comprido ondulado",
    detail: "Abaixo dos ombros, com ondas soltas",
    gender: "homem",
    length: "comprido",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "long men's hair falling below the shoulders, with loose natural waves and no fringe",
  },
  {
    id: "man-bun",
    name: "Coque masculino",
    detail: "Todo apanhado atrás",
    gender: "homem",
    length: "comprido",
    ages: ["adulto", "idoso"],
    prompt:
      "long men's hair pulled back into a man bun at the crown, with the hair at the sides smoothed back",
  },
  {
    id: "half-up-men",
    name: "Meio apanhado",
    detail: "Apanhado em cima, solto em baixo",
    gender: "homem",
    length: "comprido",
    ages: ["adulto"],
    prompt:
      "long men's hair worn half up, with the top section tied back and the rest loose on the shoulders",
  },
  {
    id: "pixie",
    name: "Pixie",
    detail: "Textura e franja de lado",
    gender: "mulher",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a textured pixie cut, short at the back and sides, with a soft side-swept fringe",
  },
  {
    id: "long-pixie",
    name: "Pixie comprido",
    detail: "Franja comprida, a cobrir as orelhas",
    gender: "mulher",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a long pixie cut that partly covers the ears, with a long side-swept fringe reaching the cheekbone",
  },
  {
    id: "bixie",
    name: "Bixie",
    detail: "Entre o pixie e o bob, em camadas",
    gender: "mulher",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a bixie cut, between a pixie and a bob, with feathered layers covering the ears and a short nape",
  },
  {
    id: "french-bob",
    name: "Bob francês",
    detail: "Pela boca, com franja direita",
    gender: "mulher",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a French bob ending at mouth level, with a straight fringe at the eyebrows",
  },
  {
    id: "short-layers",
    name: "Curto em camadas",
    detail: "Volume em cima, nuca curta",
    gender: "mulher",
    length: "curto",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a short layered women's cut with soft volume on top, light side-swept fringe and a neat tapered nape",
  },
  {
    id: "bob",
    name: "Bob pelo queixo",
    detail: "Liso, com risco ao meio",
    gender: "mulher",
    length: "medio",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a sleek, straight chin-length bob with a centre part and no fringe",
  },
  {
    id: "wavy-lob",
    name: "Long bob ondulado",
    detail: "Acima dos ombros, com ondas suaves",
    gender: "mulher",
    length: "medio",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a long bob ending just above the shoulders, with soft loose waves and a slightly off-centre part",
  },
  {
    id: "shag",
    name: "Shag com franja",
    detail: "Camadas marcadas e franja aberta",
    gender: "mulher",
    length: "medio",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a shoulder-grazing shag with choppy layers and wispy curtain bangs",
  },
  {
    id: "curly-bob",
    name: "Bob encaracolado",
    detail: "Caracóis definidos, pelo queixo",
    gender: "mulher",
    length: "medio",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "a voluminous chin-length bob with well-defined curls",
  },
  {
    id: "long-straight",
    name: "Comprido liso",
    detail: "Abaixo dos ombros, risco ao meio",
    gender: "mulher",
    length: "comprido",
    ages: ["crianca", "adulto"],
    prompt:
      "long, straight, sleek hair falling below the shoulders, with a centre part and no fringe",
  },
  {
    id: "long-waves",
    name: "Comprido ondulado",
    detail: "Em camadas, com ondas soltas",
    gender: "mulher",
    length: "comprido",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "long layered hair falling below the shoulders, with loose natural waves",
  },
  {
    id: "long-curtain-bangs",
    name: "Comprido com franja aberta",
    detail: "Camadas e franja a emoldurar a cara",
    gender: "mulher",
    length: "comprido",
    ages: ["crianca", "adulto", "idoso"],
    prompt:
      "long layered hair falling below the shoulders, with face-framing curtain bangs parted in the middle",
  },
  {
    id: "long-curls",
    name: "Comprido encaracolado",
    detail: "Caracóis com volume",
    gender: "mulher",
    length: "comprido",
    ages: ["crianca", "adulto"],
    prompt:
      "long, voluminous hair falling below the shoulders, with well-defined curls",
  },
  {
    id: "high-ponytail",
    name: "Rabo-de-cavalo alto",
    detail: "Apanhado, liso à frente",
    gender: "mulher",
    length: "comprido",
    ages: ["adulto"],
    prompt:
      "long hair in a sleek high ponytail, smoothed back from the face, with the end of the ponytail visible over one shoulder",
  },
  {
    id: "low-bun",
    name: "Coque baixo",
    detail: "Apanhado na nuca, com fios soltos",
    gender: "mulher",
    length: "comprido",
    ages: ["adulto", "idoso"],
    prompt:
      "long hair gathered in a low bun at the nape, with a centre part and a few loose strands framing the face",
  },
];
