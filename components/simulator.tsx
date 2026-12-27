"use client";

import { type ChangeEvent, useRef, useState } from "react";
import { FaceError, hide, isolate, loadDetector, prepareHead, restore, tryOn } from "../lib/face.ts";
import type { HiddenFace } from "../lib/face-mask.ts";
import { type Head, findPiece } from "../lib/hair-fit.ts";
import { AGES, type Age, GENDERS, type Gender, type Haircut, LENGTHS, type Length } from "../lib/haircuts.ts";
import type { FaceMode } from "../lib/openai.ts";
import { Avatar } from "./avatar.tsx";
import { Camera } from "./camera.tsx";
import { Framer } from "./framer.tsx";
import { Portrait } from "./portrait.tsx";

const PRICE = 0.05;
/** Os exemplos custam mais porque seguem duas imagens. */
const EXAMPLE_PRICE = 0.06;
const MAX_MARKED = 6;
const PARALLEL = 3;
const formatPrice = (value: number) => value.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `covered` é a versão com a cara tapada; se não foi possível criá-la, `problem` explica porquê. */
type Photo = {
  blob: Blob;
  url: string;
  covered?: { hidden: HiddenFace; sent: Blob; url: string };
  problem?: string;
};
/** Em "device" o corte é encaixado no próprio dispositivo e nada é enviado. */
type Mode = "device" | FaceMode;
const MODES: { id: Mode; name: string }[] = [
  { id: "device", name: "Nada" },
  { id: "hidden", name: "Foto sem a cara" },
  { id: "visible", name: "Foto toda" },
];
const MODE_HINTS: Record<Mode, string> = {
  device:
    "O corte é encaixado neste dispositivo, com cabelos já prontos. É grátis, mas menos natural, e funciona melhor de frente e com o cabelo curto ou apanhado.",
  hidden:
    "A cara é tapada neste dispositivo antes do envio e reposta no fim. Seguem para a OpenAI o cabelo, o contorno da cabeça, a roupa e o fundo.",
  visible:
    "A fotografia segue para a OpenAI com a cara à vista. O encaixe do cabelo pode ficar mais natural, mas a IA pode mudar um pouco a cara.",
};
const CHILD_GENDERS: typeof GENDERS = [
  { id: "homem", name: "Rapaz" },
  { id: "mulher", name: "Rapariga" },
];
/** Fotografia com um corte de exemplo. `sent` só tem o cabelo; se não foi possível isolá-lo, `problem` explica porquê. */
type Example = {
  id: string;
  name: string;
  image: HTMLImageElement;
  /** Miniatura: a fotografia, ou só a parte enquadrada. */
  url: string;
  busy?: boolean;
  sent?: { blob: Blob; url: string };
  problem?: string;
};
const MAX_EXAMPLES = 6;
type Result = { url?: string; busy?: boolean; error?: string; note?: string };
const NO_RESULTS = { device: {}, hidden: {}, visible: {} };
type Props = { haircuts: Omit<Haircut, "prompt">[] };

/** Abre uma fotografia escolhida pela pessoa; falha se o browser não conhecer o formato. */
async function decode(blob: Blob): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    return image;
  } catch (error) {
    URL.revokeObjectURL(image.src);
    throw error;
  }
}

export function Simulator({ haircuts }: Props) {
  const [step, setStep] = useState<"start" | "camera" | "frame" | "try">("start");
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [gender, setGender] = useState<Gender>("homem");
  const [length, setLength] = useState<Length | "todos">("todos");
  const [age, setAge] = useState<Age>("adulto");
  const [examples, setExamples] = useState<Example[]>([]);
  const [examplesError, setExamplesError] = useState("");
  /** Exemplo que está a ser enquadrado, em vez da fotografia da pessoa. */
  const [framed, setFramed] = useState<Example | null>(null);
  const [marked, setMarked] = useState<string[]>([]);
  const [chosenMode, setMode] = useState<Mode>("hidden");
  const child = age === "crianca";
  const mode = child ? "device" : chosenMode;
  // Um conjunto de resultados por modo, para se poder mudar entre eles sem perder o que já foi pago.
  const [allResults, setAllResults] = useState<Record<Mode, Record<string, Result>>>(NO_RESULTS);
  const results = allResults[mode];
  const [viewing, setViewing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [hiding, setHiding] = useState(false);
  const [split, setSplit] = useState(50);
  const file = useRef<HTMLInputElement>(null);
  const exampleFiles = useRef<HTMLInputElement>(null);
  const examplesMade = useRef(0);
  const heads = useRef(new WeakMap<Blob, Promise<Head>>());
  /** Fotografias usadas com a idade "Criança": já não podem ser enviadas, mesmo que a idade mude. */
  const childPhotos = useRef(new WeakSet<Blob>());
  const photoArea = useRef<HTMLElement>(null);
  const comparison = useRef<HTMLElement>(null);

  /** Os exemplos e alguns penteados não têm recorte para encaixar no dispositivo. */
  const available = (id: string) => mode !== "device" || !!findPiece(id);
  const visible = haircuts.filter(
    (cut) => cut.gender === gender && cut.ages.includes(age) && (length === "todos" || cut.length === length) && available(cut.id),
  );
  const cuts: { id: string; name: string }[] = [...haircuts, ...examples];
  const compared = marked.map((id) => cuts.find((cut) => cut.id === id)!);
  const pending = compared.filter((cut) => !results[cut.id]?.url && available(cut.id));
  const unavailable = marked.filter((id) => !available(id)).length;
  const cost = pending.reduce((sum, cut) => sum + (examples.some(({ id }) => id === cut.id) ? EXAMPLE_PRICE : PRICE), 0);
  const busy = Object.values(results).some((result) => result.busy);
  const isChildPhoto = !!photo && childPhotos.current.has(photo.blob);
  const blocked =
    mode === "device" ? undefined
    : isChildPhoto ? "Usaste esta fotografia com a idade Criança, por isso não pode ser enviada. Troca de fotografia para usares este modo."
    : mode === "hidden" ? photo?.problem
    : undefined;
  const viewed = cuts.find((cut) => cut.id === viewing);
  const viewedUrl = viewed && results[viewed.id]?.url;

  async function openPhoto(blob: Blob) {
    let image: HTMLImageElement;
    try {
      image = await decode(blob);
    } catch {
      setError("Não consegui abrir essa fotografia. Usa um ficheiro JPG ou PNG.");
      setStep(photo ? "try" : "start");
      return;
    }
    if (source) URL.revokeObjectURL(source.src);
    setSource(image);
    setError("");
    setStep("frame");
    loadDetector().catch(() => {}); // Adianta a descarga; se falhar, usePhoto tenta de novo e avisa.
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (chosen) void openPhoto(chosen);
  }

  async function usePhoto(blob: Blob) {
    setHiding(true);
    setError("");
    const next: Photo = { blob, url: URL.createObjectURL(blob) };
    try {
      const { hidden, sent } = await hide(blob);
      next.covered = { hidden, sent, url: URL.createObjectURL(sent) };
    } catch (error) {
      if (!(error instanceof FaceError)) console.error(error);
      next.problem = error instanceof FaceError ? error.message : "Não consegui tapar a cara nesta fotografia. Experimenta outra.";
    }
    setHiding(false);
    if (photo) {
      URL.revokeObjectURL(photo.url);
      if (photo.covered) URL.revokeObjectURL(photo.covered.url);
    }
    Object.values(allResults).forEach((set) => Object.values(set).forEach(({ url }) => url && URL.revokeObjectURL(url)));
    setAllResults(NO_RESULTS);
    setViewing(null);
    setPhoto(next);
    setStep("try");
  }

  function updateExample(id: string, changes: Partial<Example>) {
    setExamples((current) => current.map((example) => (example.id === id ? { ...example, ...changes } : example)));
  }

  /** Isola o cabelo do exemplo neste dispositivo e, se conseguir, marca-o para comparar. */
  async function prepareExample(id: string, blob: Blob) {
    updateExample(id, { busy: true, problem: undefined, sent: undefined });
    try {
      const sent = await isolate(blob);
      updateExample(id, { busy: false, sent: { blob: sent, url: URL.createObjectURL(sent) } });
      setMarked((current) => (current.includes(id) || current.length >= MAX_MARKED ? current : [...current, id]));
    } catch (error) {
      if (!(error instanceof FaceError)) console.error(error);
      const problem = error instanceof FaceError ? error.message : "Não consegui preparar esta fotografia. Experimenta outra.";
      updateExample(id, { busy: false, problem });
    }
  }

  async function chooseExamples(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files ?? [])];
    event.target.value = "";
    const room = MAX_EXAMPLES - examples.length;
    const problems = chosen.length > room ? [`Só cabem ${MAX_EXAMPLES} exemplos. Tira algum para juntares outro.`] : [];
    const added: { example: Example; blob: Blob }[] = [];
    for (const blob of chosen.slice(0, room)) {
      try {
        const image = await decode(blob);
        const number = ++examplesMade.current;
        added.push({ blob, example: { id: `exemplo-${number}`, name: `Exemplo ${number}`, image, url: image.src, busy: true } });
      } catch {
        problems.push(`Não consegui abrir "${blob.name}". Usa um ficheiro JPG ou PNG.`);
      }
    }
    setExamplesError(problems.join(" "));
    setExamples((current) => [...current, ...added.map(({ example }) => example)]);
    for (const { example, blob } of added) await prepareExample(example.id, blob);
  }

  /** Esquece os resultados de um exemplo e desmarca-o, porque o corte mudou ou foi tirado. */
  function forgetExample(example: Example) {
    if (example.sent) URL.revokeObjectURL(example.sent.url);
    if (example.url !== example.image.src) URL.revokeObjectURL(example.url);
    Object.values(allResults).forEach(({ [example.id]: result }) => result?.url && URL.revokeObjectURL(result.url));
    setAllResults((current) => {
      const { [example.id]: _hidden, ...hidden } = current.hidden;
      const { [example.id]: _visible, ...visible } = current.visible;
      return { ...current, hidden, visible };
    });
    setMarked((current) => current.filter((id) => id !== example.id));
    if (viewing === example.id) setViewing(null);
  }

  function removeExample(example: Example) {
    forgetExample(example);
    URL.revokeObjectURL(example.image.src);
    setExamples((current) => current.filter(({ id }) => id !== example.id));
    setExamplesError("");
  }

  function frameExample(example: Example) {
    setFramed(example);
    setStep("frame");
    requestAnimationFrame(() => photoArea.current?.scrollIntoView({ block: "start" }));
  }

  function closeFramer() {
    setFramed(null);
    setStep(photo ? "try" : "start");
  }

  function useFrame(blob: Blob) {
    if (!framed) return void usePhoto(blob);
    forgetExample(framed);
    updateExample(framed.id, { url: URL.createObjectURL(blob) });
    void prepareExample(framed.id, blob);
    closeFramer();
  }

  function toggle(id: string) {
    setMarked((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));
  }

  function saveResults(changes: Record<string, Result>) {
    setAllResults((current) => ({ ...current, [mode]: { ...current[mode], ...changes } }));
  }

  /** Encaixa o corte neste dispositivo, sem nenhum pedido ao servidor além do desenho do cabelo. */
  async function fit(id: string, { blob }: Photo) {
    let head = heads.current.get(blob);
    if (!head) {
      head = prepareHead(blob);
      heads.current.set(blob, head);
    }
    try {
      const { image, invented } = await tryOn(await head, id);
      const note = invented ? "O teu cabelo tapa mais do que este corte: o que se vê por trás é aproximado." : undefined;
      saveResults({ [id]: { url: URL.createObjectURL(image), note } });
    } catch (error) {
      if (!(error instanceof FaceError)) console.error(error);
      heads.current.delete(blob);
      saveResults({ [id]: { error: error instanceof FaceError ? error.message : "Não consegui encaixar este corte. Tenta de novo." } });
    }
  }

  async function simulate(id: string, { blob, covered }: Photo, mode: FaceMode) {
    const save = (result: Result) => saveResults({ [id]: result });
    // A fotografia com a cara à vista só segue se a pessoa o escolheu.
    const sent = mode === "visible" ? blob : covered?.sent;
    if (!sent) return;
    const example = examples.find((other) => other.id === id);
    try {
      const form = new FormData();
      form.set("photo", sent, "photo.jpg");
      form.set("face", mode);
      if (example?.sent) form.set("example", example.sent.blob, "example.jpg");
      else form.set("haircut", id);
      const response = await fetch("/api/simulate", { method: "POST", body: form });
      if (response.ok) {
        const image = await response.blob();
        const final = mode === "hidden" && covered ? await restore(covered.hidden, image) : image;
        save({ url: URL.createObjectURL(final) });
      } else {
        const reply = await response.json().catch(() => null);
        save({ error: reply?.error ?? "Algo falhou no servidor. Tenta de novo." });
      }
    } catch (error) {
      save({ error: error instanceof FaceError ? error.message : "Sem ligação ao servidor. Tenta de novo." });
    }
  }

  async function generate(ids: string[]) {
    if (!photo || blocked) return;
    if (child) childPhotos.current.add(photo.blob);
    for (const id of ids) if (results[id]?.url) URL.revokeObjectURL(results[id].url);
    if (viewing && ids.includes(viewing)) setViewing(null);
    saveResults(Object.fromEntries(ids.map((id) => [id, { busy: true }])));
    requestAnimationFrame(() => comparison.current?.scrollIntoView({ block: "start" }));
    const queue = [...ids];
    const work = async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        await (mode === "device" ? fit(id, photo) : simulate(id, photo, mode));
      }
    };
    await Promise.all(Array.from({ length: mode === "device" ? 1 : PARALLEL }, work));
  }

  function view(id: string) {
    setViewing(id);
    setSplit(50);
    photoArea.current?.scrollIntoView({ block: "start" });
  }

  return (
    <main className="simulator">
      <h1>Simulador de cortes</h1>
      <input ref={file} type="file" accept="image/*" hidden onChange={chooseFile} aria-label="Fotografia" />
      <input
        ref={exampleFiles}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={chooseExamples}
        aria-label="Fotografias de exemplo"
      />

      <section className="photo" ref={photoArea}>
        {step === "camera" && <Camera onPhoto={openPhoto} onClose={() => setStep(photo ? "try" : "start")} />}
        {step === "frame" && (framed || source) && (
          <Framer
            key={(framed?.image ?? source!).src}
            image={framed?.image ?? source!}
            busy={hiding && (mode === "device" ? "A preparar a fotografia…" : "A tapar a cara…")}
            onDone={useFrame}
            onCancel={closeFramer}
          >
            {framed
              ? "Enquadra a pessoa que tem o corte, com o cabelo todo visível, e deixa as outras de fora."
              : mode === "device"
                ? "Arrasta para centrar a cara, com o cabelo todo visível, e deixa de fora outras pessoas. A fotografia não é enviada."
                : "Arrasta para centrar a cara, com o cabelo todo visível. Se tens franja, afasta-a da testa. " +
                  "Deixa de fora outras pessoas: só o que está na moldura pode ser enviado."}
          </Framer>
        )}
        {(step === "start" || step === "try") && (
          <>
            <div className="stage">
              {photo ? <img src={photo.url} alt="Antes" /> : <Portrait />}
              {viewed && viewedUrl && (
                <>
                  <img src={viewedUrl} alt={`Depois: ${viewed.name}`} style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
                  <span className="divider" style={{ left: `${split}%` }} />
                  <span className="tag before">Antes</span>
                  <span className="tag after">{viewed.name}</span>
                  <input
                    className="split"
                    type="range"
                    min="0"
                    max="100"
                    value={split}
                    onChange={(event) => setSplit(Number(event.target.value))}
                    aria-label="Comparar antes e depois"
                  />
                </>
              )}
            </div>
            <div className="actions">
              <button className={photo ? "" : "primary"} disabled={busy} onClick={() => file.current?.click()}>
                {photo ? "Trocar fotografia" : "Carregar fotografia"}
              </button>
              <button disabled={busy} onClick={() => { setError(""); setStep("camera"); }}>Usar a câmara</button>
              {viewed && viewedUrl && mode !== "device" && (
                <button disabled={busy} onClick={() => generate([viewed.id])}>Gerar de novo</button>
              )}
            </div>
            <p className="error" role="alert">{error}</p>
          </>
        )}
      </section>

      <section className="choice">
        {mode !== "device" && (
          <fieldset className="cuts" disabled={busy || step === "frame"}>
            <legend>Cortes das tuas fotografias</legend>
            <p className="hint">
              Viste um corte de que gostas? Carrega uma ou mais fotografias. Só o cabelo segue para a OpenAI: a cara, a roupa e
              o fundo são tirados neste dispositivo.
            </p>
            {examples.map((example) => (
              <div key={example.id} className="example">
                <label className="cut">
                  <input
                    type="checkbox"
                    checked={marked.includes(example.id)}
                    disabled={!example.sent || (!marked.includes(example.id) && marked.length >= MAX_MARKED)}
                    onChange={() => toggle(example.id)}
                  />
                  <img src={example.url} alt="" />
                  <span>
                    <strong>{example.name}</strong>
                    {example.busy && <small role="status">A isolar o cabelo…</small>}
                    {example.problem && <small className="error" role="alert">{example.problem}</small>}
                  </span>
                  {results[example.id]?.url && <em>Feito</em>}
                </label>
                <div className="card-actions">
                  <button disabled={example.busy} onClick={() => frameExample(example)} aria-label={`Enquadrar ${example.name}`}>
                    Enquadrar
                  </button>
                  <button disabled={example.busy} onClick={() => removeExample(example)} aria-label={`Apagar ${example.name}`}>
                    Apagar
                  </button>
                </div>
              </div>
            ))}
            <button disabled={examples.length >= MAX_EXAMPLES} onClick={() => exampleFiles.current?.click()}>
              Carregar exemplos
            </button>
            <p className="error" role="alert">{examplesError}</p>
          </fieldset>
        )}
        <Options label="Para" options={child ? CHILD_GENDERS : GENDERS} value={gender} onChange={setGender} />
        <Options label="Idade" options={AGES} value={age} onChange={setAge} disabled={busy} />
        <Options label="Tamanho" options={[{ id: "todos", name: "Todos" }, ...LENGTHS]} value={length} onChange={setLength} />
        {!child && <Options label="Enviar à OpenAI" options={MODES} value={mode} onChange={setMode} disabled={busy} />}
        <p className="hint">
          {child && "As fotografias de crianças nunca são enviadas. "}
          {MODE_HINTS[mode]}
        </p>
        {blocked && <p className="error" role="alert">{blocked}</p>}
        <fieldset className="cuts" disabled={busy}>
          <legend>Cortes do catálogo</legend>
          <div className="list">
            {visible.map((cut) => (
              <label key={cut.id} className="cut">
                <input
                  type="checkbox"
                  checked={marked.includes(cut.id)}
                  disabled={!marked.includes(cut.id) && marked.length >= MAX_MARKED}
                  onChange={() => toggle(cut.id)}
                />
                <Avatar id={cut.id} />
                <span>
                  <strong>{cut.name}</strong>
                  <small>{cut.detail}</small>
                </span>
                {results[cut.id]?.url && <em>Feito</em>}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="hint" role="status">
          {marked.length} de {MAX_MARKED} marcados. Mudar os filtros não apaga o que marcaste.
          {unavailable > 0 && ` ${unavailable === 1 ? "Um deles precisa" : `${unavailable} deles precisam`} da OpenAI e não ${unavailable === 1 ? "entra" : "entram"} neste modo.`}
        </p>
        <button
          className="primary"
          onClick={() => generate(pending.map((cut) => cut.id))}
          disabled={busy || !pending.length || step !== "try" || !!blocked}
        >
          {busy
            ? "A cortar…"
            : pending.length
              ? `Gerar ${pending.length} ${pending.length === 1 ? "corte" : "cortes"} (${mode === "device" ? "grátis" : `cerca de ${formatPrice(cost)} $`})`
              : marked.length > unavailable
                ? "Cortes prontos"
                : "Marca pelo menos um corte"}
        </button>
        {!photo && marked.length > 0 && <p className="hint">Falta a fotografia para poderes gerar os cortes.</p>}
        <p className="hint">
          {mode !== "device" && "Usa só fotografias de adultos, também nos exemplos. Para crianças, escolhe a idade Criança. "}
          Esta aplicação não guarda nada, e as imagens desaparecem quando fechas a página.
        </p>
        {mode !== "device" && ((photo && !blocked) || examples.some((example) => example.sent)) && (
          <details>
            <summary>Ver o que é enviado</summary>
            <div className="sent">
              {photo && !blocked && (
                <figure>
                  <img src={mode === "hidden" ? photo.covered?.url : photo.url} alt="" />
                  <figcaption>A tua fotografia</figcaption>
                </figure>
              )}
              {examples.map(({ id, name, sent }) => sent && (
                <figure key={id}>
                  <img src={sent.url} alt="" />
                  <figcaption>{name}</figcaption>
                </figure>
              ))}
            </div>
          </details>
        )}
      </section>

      {photo && compared.some((cut) => results[cut.id]) && (
        <section className="comparison" ref={comparison}>
          <h2>Lado a lado</h2>
          <p className="hint">Tira os que não te convencem até ficarem só os preferidos. Podes voltar a marcá-los sem pagar.</p>
          <ul>
            <li>
              <img src={photo.url} alt="Fotografia original" />
              <strong>Original</strong>
            </li>
            {compared.map((cut) => {
              const result = results[cut.id];
              if (!result) return null;
              return (
                <li key={cut.id}>
                  {result.url ? (
                    <img src={result.url} alt={cut.name} />
                  ) : (
                    <div className="placeholder">
                      {result.busy ? <p className="working">A cortar…</p> : <p className="error" role="alert">{result.error}</p>}
                    </div>
                  )}
                  <strong>{cut.name}</strong>
                  {result.note && <p className="hint">{result.note}</p>}
                  <div className="card-actions">
                    {result.url && <button onClick={() => view(cut.id)}>Antes e depois</button>}
                    {result.url && <a className="button" href={result.url} download={`${cut.id}.jpg`}>Guardar</a>}
                    {result.error && <button disabled={busy} onClick={() => generate([cut.id])}>Tentar de novo</button>}
                    {!result.busy && <button onClick={() => toggle(cut.id)}>Tirar</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}

type OptionsProps<T extends string> = {
  label: string;
  options: { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
};

function Options<T extends string>({ label, options, value, onChange, disabled }: OptionsProps<T>) {
  return (
    <fieldset className="options" disabled={disabled}>
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={option.id}>
          <input type="radio" name={label} checked={option.id === value} onChange={() => onChange(option.id)} />
          <span>{option.name}</span>
        </label>
      ))}
    </fieldset>
  );
}
