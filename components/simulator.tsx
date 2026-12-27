"use client";

import { type ChangeEvent, useRef, useState } from "react";
import type { Haircut } from "../lib/haircuts.ts";
import { Camera } from "./camera.tsx";
import { Framer } from "./framer.tsx";

type Photo = { blob: Blob; url: string };
type Props = { haircuts: Omit<Haircut, "prompt">[] };

export function Simulator({ haircuts }: Props) {
  const [step, setStep] = useState<"start" | "camera" | "frame" | "try">("start");
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [selected, setSelected] = useState(haircuts[0].id);
  const [results, setResults] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [split, setSplit] = useState(50);
  const file = useRef<HTMLInputElement>(null);
  const photoArea = useRef<HTMLElement>(null);

  const haircut = haircuts.find((cut) => cut.id === selected)!;
  const result = results[selected];

  async function openPhoto(blob: Blob) {
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(image.src);
      setError("Não consegui abrir essa fotografia. Usa um ficheiro JPG ou PNG.");
      setStep("start");
      return;
    }
    if (source) URL.revokeObjectURL(source.src);
    setSource(image);
    setError("");
    setStep("frame");
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (chosen) void openPhoto(chosen);
  }

  function usePhoto(blob: Blob) {
    if (photo) URL.revokeObjectURL(photo.url);
    Object.values(results).forEach((url) => URL.revokeObjectURL(url));
    setResults({});
    setPhoto({ blob, url: URL.createObjectURL(blob) });
    setStep("try");
  }

  async function simulate() {
    if (!photo) return;
    // No telemóvel o botão fica abaixo da fotografia, onde o resultado vai aparecer.
    photoArea.current?.scrollIntoView({ block: "nearest" });
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("photo", photo.blob, "photo.jpg");
      form.set("haircut", selected);
      const response = await fetch("/api/simulate", { method: "POST", body: form });
      if (response.ok) {
        const url = URL.createObjectURL(await response.blob());
        setResults((current) => ({ ...current, [selected]: url }));
        setSplit(50);
      } else {
        const reply = await response.json().catch(() => null);
        setError(reply?.error ?? "Algo falhou no servidor. Tenta de novo.");
      }
    } catch {
      setError("Sem ligação ao servidor. Tenta de novo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="simulator">
      <h1>Simulador de cortes</h1>
      <input ref={file} type="file" accept="image/*" hidden onChange={chooseFile} aria-label="Fotografia" />

      <section className="photo" ref={photoArea}>
        {step === "camera" && <Camera onPhoto={openPhoto} onClose={() => setStep(photo ? "try" : "start")} />}
        {step === "frame" && source && (
          <Framer key={source.src} image={source} onDone={usePhoto} onCancel={() => setStep(photo ? "try" : "start")} />
        )}
        {(step === "start" || step === "try") && (
          <>
            <div className="stage" aria-busy={busy}>
              {photo ? <img src={photo.url} alt="Antes" /> : <Portrait />}
              {photo && result && (
                <>
                  <img src={result} alt={`Depois: ${haircut.name}`} style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
                  <span className="divider" style={{ left: `${split}%` }} />
                  <span className="tag before">Antes</span>
                  <span className="tag after">Depois</span>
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
              {busy && <p className="stage-message working" role="status">A cortar… demora cerca de 15 segundos</p>}
            </div>
            <div className="actions">
              <button className={photo ? "" : "primary"} disabled={busy} onClick={() => file.current?.click()}>
                {photo ? "Trocar fotografia" : "Carregar fotografia"}
              </button>
              <button disabled={busy} onClick={() => { setError(""); setStep("camera"); }}>Usar a câmara</button>
              {result && (
                <a className="button" href={result} download={`${selected}.jpg`}>Guardar imagem</a>
              )}
            </div>
          </>
        )}
      </section>

      <section className="choice">
        <fieldset disabled={busy}>
          <legend>Escolhe o corte</legend>
          {haircuts.map((cut) => (
            <label key={cut.id} className="cut">
              <input
                type="radio"
                name="haircut"
                value={cut.id}
                checked={cut.id === selected}
                onChange={() => { setSelected(cut.id); setError(""); }}
              />
              <span>
                <strong>{cut.name}</strong>
                <small>{cut.detail}</small>
              </span>
              {results[cut.id] && <em>Feito</em>}
            </label>
          ))}
        </fieldset>
        <button className="primary" onClick={simulate} disabled={busy || !photo || step !== "try"}>
          {busy ? "A experimentar…" : result ? "Gerar outra vez" : "Experimentar este corte"}
        </button>
        <p className="error" role="alert">{error}</p>
        <p className="hint">
          Cada imagem custa cerca de 0,04 $. A fotografia é enviada à OpenAI para criar o corte. Esta aplicação não a
          guarda, e as imagens desaparecem quando fechas a página.
        </p>
      </section>
    </main>
  );
}

function Portrait() {
  return (
    <svg viewBox="0 0 200 300" role="img" aria-label="Ainda sem fotografia" preserveAspectRatio="xMidYMax slice">
      <path d="M10 300c2-52 34-70 90-70s88 18 90 70z" fill="#a8202c" />
      <path d="M78 190h44v44c-6 16-38 16-44 0z" fill="#d79c7c" />
      <path d="M78 200c12 12 32 12 44 0v12c-12 12-32 12-44 0z" fill="#b97c60" />
      <path d="M52 124c0-46 20-64 48-64s48 18 48 64c0 50-22 80-48 80s-48-30-48-80z" fill="#eab798" />
      <path d="M100 60c28 0 48 18 48 64 0 50-22 80-48 80 20-14 30-44 30-80 0-34-10-56-30-64z" fill="#d79c7c" />
      <path d="M46 132c-10-62 18-92 58-92 36 0 58 28 50 92l-8-2c0-22-6-36-14-44-26 8-54 6-70-4-6 12-8 28-8 48z" fill="#2a1a18" />
      <path d="M62 82c-2-18 16-32 42-32-18 6-28 16-30 36z" fill="#5a3a33" />
      <path d="M72 128h16M112 128h16" stroke="#2a1a18" strokeWidth="5" strokeLinecap="round" />
      <path d="M86 172c8 6 20 6 28 0" stroke="#a8202c" strokeWidth="4" strokeLinecap="round" fill="none" />
    </svg>
  );
}
