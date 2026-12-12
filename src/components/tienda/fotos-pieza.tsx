"use client";

import { useRef, useState, useTransition } from "react";
import { quitarFoto, subirFoto } from "@/lib/acciones/tienda";

/** Reduce la foto en el navegador (máx. 1600 px, WebP) para que suba rápido y pese poco. */
async function reducir(archivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(archivo);
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(bmp.width * escala);
  lienzo.height = Math.round(bmp.height * escala);
  lienzo.getContext("2d")!.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo procesar la foto"))), "image/webp", 0.86));
}

export function FotosPieza({ productoId, iniciales, publicada, editable }: { productoId: string; iniciales: string[]; publicada: boolean; editable: boolean }) {
  const [fotos, setFotos] = useState(iniciales);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);

  const elegir = (lista: FileList | null) => {
    if (!lista?.length) return;
    iniciar(async () => {
      setError(null);
      for (const a of Array.from(lista).slice(0, 6 - fotos.length)) {
        try {
          const blob = await reducir(a);
          const fd = new FormData();
          fd.set("producto_id", productoId);
          fd.set("foto", new File([blob], "foto.webp", { type: "image/webp" }));
          const r = await subirFoto(fd);
          if (r.error) { setError(r.error); break; }
          setFotos(r.fotos!);
        } catch (e) { setError((e as Error).message); break; }
      }
      if (entrada.current) entrada.current.value = "";
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {fotos.map((f, i) => (
          <div key={f} className="group relative aspect-square overflow-hidden rounded-2xl border border-borde">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f} alt={`Foto ${i + 1}`} className="size-full object-cover" />
            {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-surface/90 px-2 py-0.5 text-[10px]">Principal</span>}
            {editable && (
              <button type="button" disabled={ocupado} aria-label={`Quitar foto ${i + 1}`}
                onClick={() => iniciar(async () => { const r = await quitarFoto(productoId, f); if (r.error) setError(r.error); else setFotos(r.fotos!); })}
                className="absolute right-1.5 top-1.5 size-7 rounded-full border-0 bg-surface/90 text-text opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100">×</button>
            )}
          </div>
        ))}
        {editable && fotos.length < 6 && (
          <button type="button" onClick={() => entrada.current?.click()} disabled={ocupado}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-ghost-border bg-transparent text-xs text-muted">
            <span className="text-2xl font-light">+</span>{ocupado ? "Subiendo…" : "Agregar foto"}
          </button>
        )}
      </div>
      <input ref={entrada} type="file" accept="image/*" multiple className="hidden" onChange={(e) => elegir(e.target.files)} />
      {error && <p role="alert" className="m-0 text-sm text-bad-fg">{error}</p>}
      <p className="m-0 text-xs text-muted">
        {publicada ? "Esta pieza se ve en la tienda en línea." : "Esta pieza no está publicada: márcala en “Publicar en la tienda en línea” abajo."} Hasta 6 fotos; la primera es la principal. Fondo claro y luz natural lucen mejor.
      </p>
    </div>
  );
}
