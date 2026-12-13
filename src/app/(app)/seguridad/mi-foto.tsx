"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Carne, type DatosCarne } from "@/components/carne/carne";
import { subirMiFoto } from "@/lib/acciones/equipos";
import { reducirImagen } from "@/lib/imagen";

/** Vista del carné propio con botón para cambiar la foto. */
export function MiFoto({ datos }: { datos: DatosCarne }) {
  const [foto, setFoto] = useState(datos.foto ?? null);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const elegir = (f: File | undefined) => {
    if (!f) return;
    iniciar(async () => {
      setError(null);
      try {
        const archivo = await reducirImagen(f, 600, 0.86);
        const fd = new FormData();
        fd.set("foto", archivo);
        const r = await subirMiFoto(fd);
        if (r.error) setError(r.error);
        else { setFoto(r.foto!); router.refresh(); }
      } catch (e) { setError((e as Error).message); }
      if (entrada.current) entrada.current.value = "";
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-6">
      <Carne datos={{ ...datos, foto }} />
      <div className="flex max-w-[320px] flex-col gap-3 text-sm">
        <p className="m-0 text-muted">Así se ve tu carné en la pantalla de ingreso de los equipos donde entras. Usa una foto de frente, con buena luz.</p>
        <button type="button" onClick={() => entrada.current?.click()} disabled={subiendo}
          className="inline-flex h-[42px] items-center self-start rounded-full border-0 bg-teal px-[18px] text-sm font-medium text-white">
          {subiendo ? "Subiendo…" : foto ? "Cambiar foto" : "Subir foto"}
        </button>
        <input ref={entrada} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => elegir(e.target.files?.[0])} />
        {error && <p role="alert" className="m-0 text-bad-fg">{error}</p>}
      </div>
    </div>
  );
}
