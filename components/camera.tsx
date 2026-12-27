"use client";

import { useEffect, useRef, useState } from "react";

type Props = { onPhoto: (photo: Blob) => void; onClose: () => void };

export function Camera({ onPhoto, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let stream: MediaStream | undefined;
    let closed = false;
    (async () => {
      try {
        // Fora de HTTPS o browser não expõe mediaDevices.
        if (!navigator.mediaDevices) throw new Error("mediaDevices indisponível");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (closed) stream.getTracks().forEach((track) => track.stop());
        else if (video.current) video.current.srcObject = stream;
      } catch {
        if (!closed) setError("Não consegui abrir a câmara. Autoriza-a no browser ou carrega uma fotografia.");
      }
    })();
    return () => {
      closed = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function capture() {
    const source = video.current!;
    const canvas = document.createElement("canvas");
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    canvas.getContext("2d")!.drawImage(source, 0, 0);
    canvas.toBlob((blob) => blob && onPhoto(blob), "image/jpeg", 0.95);
  }

  return (
    <>
      <div className="stage">
        {error ? (
          <p className="stage-message" role="alert">{error}</p>
        ) : (
          <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} />
        )}
      </div>
      <div className="actions">
        <button className="primary" onClick={capture} disabled={!ready}>Tirar fotografia</button>
        <button onClick={onClose}>Cancelar</button>
      </div>
    </>
  );
}
