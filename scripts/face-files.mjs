// Prepara em public/face/ os ficheiros da detecção de caras, para o browser os ir buscar só a este site.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const target = new URL("public/face/", root);
const wasm = new URL("node_modules/@mediapipe/tasks-vision/wasm/", root);
const MODELS = [
  {
    name: "face_landmarker.task",
    url: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    sha256: "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
  },
  {
    name: "selfie_multiclass_256x256.tflite",
    url: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite",
    sha256: "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0",
  },
];

const matches = (data, model) => createHash("sha256").update(data).digest("hex") === model.sha256;

await mkdir(target, { recursive: true });
for (const file of await readdir(wasm)) {
  if (!file.includes("_module_")) await copyFile(new URL(file, wasm), new URL(file, target));
}
for (const model of MODELS) {
  const path = new URL(model.name, target);
  const existing = await readFile(path).catch(() => null);
  if (existing && matches(existing, model)) continue;
  const response = await fetch(model.url);
  if (!response.ok) throw new Error(`${model.name}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (!matches(data, model)) throw new Error(`${model.name}: o ficheiro descarregado não é o esperado`);
  await writeFile(path, data);
}
console.log(`Ficheiros da detecção de caras prontos em ${fileURLToPath(target)}`);
