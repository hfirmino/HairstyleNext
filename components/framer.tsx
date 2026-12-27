"use client";

import { type PointerEvent, useRef, useState } from "react";

const WIDTH = 1024;
const HEIGHT = 1536;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type Props = { image: HTMLImageElement; busy: boolean; onDone: (photo: Blob) => void; onCancel: () => void };

/** Enquadra a fotografia em 2:3. Só a parte dentro da moldura sai do dispositivo. */
export function Framer({ image, busy, onDone, onCancel }: Props) {
  const [zoom, setZoom] = useState(1);
  const [centre, setCentre] = useState({ x: 0.5, y: 0.5 });
  const drag = useRef<{ x: number; y: number } | null>(null);

  // Tamanho da imagem em múltiplos da moldura, e centro limitado para não deixar margens vazias.
  const ratio = image.naturalWidth / image.naturalHeight / (WIDTH / HEIGHT);
  const width = Math.max(1, ratio) * zoom;
  const height = Math.max(1, 1 / ratio) * zoom;
  const x = clamp(centre.x, 0.5 / width, 1 - 0.5 / width);
  const y = clamp(centre.y, 0.5 / height, 1 - 0.5 / height);
  const left = 0.5 - x * width;
  const top = 0.5 - y * height;

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const frame = event.currentTarget.getBoundingClientRect();
    const dx = (event.clientX - drag.current.x) / frame.width / width;
    const dy = (event.clientY - drag.current.y) / frame.height / height;
    drag.current = { x: event.clientX, y: event.clientY };
    setCentre({ x: x - dx, y: y - dy });
  }

  function finish() {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, left * WIDTH, top * HEIGHT, width * WIDTH, height * HEIGHT);
    canvas.toBlob((blob) => blob && onDone(blob), "image/jpeg", 0.92);
  }

  return (
    <>
      <div
        className="stage framing"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <img
          src={image.src}
          alt="A tua fotografia"
          draggable={false}
          style={{
            left: `${left * 100}%`,
            top: `${top * 100}%`,
            width: `${width * 100}%`,
            height: `${height * 100}%`,
          }}
        />
      </div>
      <div className="actions">
        <label className="zoom">
          Aproximar
          <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
        <p className="hint">
          Arrasta para centrar a cara, com o cabelo todo visível. Se tens franja, afasta-a da testa.
          Deixa de fora outras pessoas: o que está na moldura é enviado, com a tua cara tapada.
        </p>
        <button className="primary" disabled={busy} onClick={finish}>{busy ? "A tapar a cara…" : "Usar este enquadramento"}</button>
        <button disabled={busy} onClick={onCancel}>Escolher outra</button>
      </div>
    </>
  );
}
