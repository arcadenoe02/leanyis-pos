"use client";

import { useEffect, useRef, useState } from "react";

/** Lector de QR / código de barras con la cámara del celular o del computador. */
export function Escaner({ alLeer, alCerrar }: { alLeer: (texto: string) => void; alCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let detener: (() => void) | undefined;
    let vivo = true;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const lector = new BrowserMultiFormatReader();
        const controles = await lector.decodeFromVideoDevice(undefined, video.current!, (r) => {
          if (r && vivo) {
            vivo = false;
            alLeer(r.getText());
          }
        });
        detener = () => controles.stop();
        if (!vivo) detener();
      } catch {
        setError("No se pudo abrir la cámara. Revisa los permisos del navegador.");
      }
    })();
    return () => {
      vivo = false;
      detener?.();
    };
  }, [alLeer]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Escanear código" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={alCerrar}>
      <div className="flex w-full max-w-md flex-col gap-3 rounded-3xl bg-surface p-4 text-text" onClick={(e) => e.stopPropagation()}>
        <span className="text-base font-medium">Apunta al código QR de la pieza</span>
        {error ? <p className="m-0 text-sm text-bad-fg">{error}</p> : <video ref={video} className="aspect-square w-full rounded-2xl bg-black object-cover" muted playsInline />}
        <button type="button" onClick={alCerrar} className="h-[42px] rounded-full border border-ghost-border bg-ghost text-sm text-text">Cerrar</button>
      </div>
    </div>
  );
}
