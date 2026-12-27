export type Haircut = {
  id: string;
  name: string;
  detail: string;
  /** Descrição em inglês enviada à IA. */
  prompt: string;
};

export const HAIRCUTS: Haircut[] = [
  {
    id: "buzz-cut",
    name: "Máquina curta",
    detail: "Muito curto, igual em toda a cabeça",
    prompt: "a very short, even buzz cut, about 6 mm long all over",
  },
  {
    id: "side-part-fade",
    name: "Risco ao lado com fade",
    detail: "Curto, com os lados em degradé",
    prompt:
      "a classic side part, about 6 cm long on top and combed to the side, with a mid fade on the sides",
  },
  {
    id: "pixie",
    name: "Pixie",
    detail: "Curto, com textura e franja de lado",
    prompt: "a textured pixie cut, short at the back and sides, with a soft side-swept fringe",
  },
  {
    id: "bob",
    name: "Bob pelo queixo",
    detail: "Médio, liso, com risco ao meio",
    prompt: "a sleek, straight chin-length bob with a centre part and no fringe",
  },
  {
    id: "long-waves",
    name: "Comprido ondulado",
    detail: "Abaixo dos ombros, em camadas",
    prompt: "long layered hair falling below the shoulders, with loose natural waves",
  },
];
