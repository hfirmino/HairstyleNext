import type { FaceLandmarker, ImageSegmenter } from "@mediapipe/tasks-vision";
import { type HiddenFace, type Pixels, hideFace, restoreFace } from "./face-mask.ts";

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

async function read(blob: Blob): Promise<Pixels> {
  const image = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  image.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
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

/** Tapa a cara neste dispositivo. Falha, em vez de deixar passar a fotografia, se não a conseguir tapar bem. */
export async function hide(photo: Blob): Promise<{ hidden: HiddenFace; sent: Blob }> {
  const { landmarker, segmenter } = await loadDetector();
  const pixels = await read(photo);
  const image = new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height);
  const faces = landmarker.detect(image).faceLandmarks;
  if (!faces.length) throw new FaceError("Não encontrei uma cara nesta fotografia. Escolhe uma de frente, com boa luz.");
  if (faces.length > 1) throw new FaceError("Há mais do que uma cara na moldura. Aproxima para ficar só a tua.");
  const segmented = segmenter.segment(image);
  const mask = segmented.categoryMask!;
  const classes = new Uint8Array(mask.getAsUint8Array());
  segmented.close();
  const points = faces[0].map((p) => ({ x: p.x * pixels.width, y: p.y * pixels.height }));
  const hidden = hideFace(pixels, classes, points);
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
