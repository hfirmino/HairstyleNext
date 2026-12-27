import type { FaceLandmarker, ImageSegmenter } from "@mediapipe/tasks-vision";
import { type HiddenFace, type Pixels, type Point, hideFace, restoreFace } from "./face-mask.ts";
import { type Box, hairBox, isolateHair } from "./example-hair.ts";

/** Problema com a fotografia ou o dispositivo, com uma mensagem para mostrar à pessoa. */
export class FaceError extends Error {}

type Detector = { landmarker: FaceLandmarker; segmenter: ImageSegmenter };
let detector: Promise<Detector> | null = null;

async function load(): Promise<Detector> {
  const { FaceLandmarker, FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks("/face");
  const [landmarker, segmenter] = await Promise.all([
    FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: "/face/face_landmarker.task", delegate: "CPU" },
      numFaces: 4,
    }),
    ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: "/face/selfie_multiclass_256x256.tflite", delegate: "CPU" },
      outputCategoryMask: true,
      outputConfidenceMasks: false,
    }),
  ]);
  return { landmarker, segmenter };
}

/** Começa a descarregar a detecção de caras; pode ser chamada várias vezes. */
export function loadDetector(): Promise<Detector> {
  detector ??= load().catch((error) => {
    detector = null;
    console.error("Detecção de caras indisponível:", error);
    throw new FaceError("Não consegui preparar a protecção da cara neste browser. Verifica a ligação e tenta de novo.");
  });
  return detector;
}

/** Lê uma parte da imagem, reduzida para o lado maior não passar de `max`. */
function readPart(image: ImageBitmap, part: Box, max = Infinity): Pixels {
  const scale = Math.min(1, max / Math.max(part.width, part.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(part.width * scale));
  canvas.height = Math.max(1, Math.round(part.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, part.left, part.top, part.width, part.height, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function read(blob: Blob): Promise<Pixels> {
  const image = await createImageBitmap(blob);
  const pixels = readPart(image, { left: 0, top: 0, width: image.width, height: image.height });
  image.close();
  return pixels;
}

function write(pixels: Pixels): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(pixels.width, pixels.height);
  image.data.set(pixels.data);
  context.putImageData(image, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new FaceError("Não consegui criar a imagem."))), "image/jpeg", 0.95),
  );
}

function findFaces({ landmarker }: Detector, { data, width, height }: Pixels): Point[][] {
  const image = new ImageData(new Uint8ClampedArray(data), width, height);
  return landmarker.detect(image).faceLandmarks.map((face) => face.map((p) => ({ x: p.x * width, y: p.y * height })));
}

/** Classe de cada píxel: cabelo, cara, roupa, fundo… */
function classify({ segmenter }: Detector, { data, width, height }: Pixels): Uint8Array {
  const segmented = segmenter.segment(new ImageData(new Uint8ClampedArray(data), width, height));
  const classes = new Uint8Array(segmented.categoryMask!.getAsUint8Array());
  segmented.close();
  return classes;
}

/** Tapa a cara neste dispositivo. Falha, em vez de deixar passar a fotografia, se não a conseguir tapar bem. */
export async function hide(photo: Blob): Promise<{ hidden: HiddenFace; sent: Blob }> {
  const detector = await loadDetector();
  const pixels = await read(photo);
  const faces = findFaces(detector, pixels);
  if (!faces.length) throw new FaceError("Não encontrei uma cara nesta fotografia. Escolhe uma de frente, com boa luz.");
  if (faces.length > 1) throw new FaceError("Há mais do que uma cara na moldura. Aproxima para ficar só a tua.");
  const hidden = hideFace(pixels, classify(detector, pixels), faces[0]);
  if (hidden === "hair") throw new FaceError("O cabelo tapa-te a testa. Afasta a franja e tira outra fotografia, para veres os cortes na tua cara.");
  if (!hidden) throw new FaceError("Não consegui tapar bem a cara. Escolhe uma fotografia de frente e mais próxima.");
  return { hidden, sent: await write(hidden.covered) };
}

/** Repõe a cara original na imagem criada pela IA. */
export async function restore(hidden: HiddenFace, result: Blob): Promise<Blob> {
  const image = restoreFace(hidden, await read(result));
  if (!image) throw new FaceError("A IA não deixou espaço para a tua cara. Tenta de novo.");
  return write(image);
}

/**
 * Prepara, neste dispositivo, uma fotografia com um corte de exemplo: só fica o cabelo, sobre formas lisas.
 * A cara, a roupa e o fundo dessa pessoa nunca são enviados.
 */
export async function isolate(photo: Blob): Promise<Blob> {
  const detector = await loadDetector();
  const image = await createImageBitmap(photo);
  try {
    // Primeiro encontra o cabelo na fotografia toda; depois repete só nessa zona, com mais pormenor.
    const whole = readPart(image, { left: 0, top: 0, width: image.width, height: image.height }, 1024);
    if (findFaces(detector, whole).length > 1) {
      throw new FaceError("Há mais do que uma pessoa nesta fotografia. Enquadra só a que tem o corte.");
    }
    const box = hairBox(classify(detector, whole), whole.width, whole.height);
    if (!box) throw new FaceError("Não encontrei cabelo suficiente nesta fotografia. Enquadra mais de perto ou escolhe outra.");
    const scale = image.width / whole.width;
    const part = { left: box.left * scale, top: box.top * scale, width: box.width * scale, height: box.height * scale };
    const pixels = readPart(image, part, 1536);
    if (Math.max(pixels.width, pixels.height) < 200) {
      throw new FaceError("O corte está demasiado pequeno nesta fotografia. Escolhe uma com mais resolução.");
    }
    const faces = findFaces(detector, pixels);
    if (faces.length > 1) throw new FaceError("Há mais do que uma pessoa nesta fotografia. Enquadra só a que tem o corte.");
    return await write(isolateHair(pixels, classify(detector, pixels), faces[0]));
  } finally {
    image.close();
  }
}
