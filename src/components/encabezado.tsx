"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { MODULOS } from "@/lib/permisos";
import { Marca, type MarcaEmpresa } from "@/components/logo";

const TITULOS_EXTRA: Record<string, string> = { "/plataforma": "Plataforma" };

export function tituloDeRuta(ruta: string) {
  if (TITULOS_EXTRA[ruta]) return TITULOS_EXTRA[ruta];
  const m = MODULOS.find((x) => ruta === x.ruta || ruta.startsWith(x.ruta + "/"));
  return m ? (m.id === "caja" ? "Caja" : m.id === "tienda" ? "Tienda" : m.etiqueta) : "Inicio";
}

/** Cabecera de vidrio flotante con título grande al centro. */
export function Encabezado({ acciones, titulo, empresa }: { acciones: ReactNode; titulo?: string; empresa?: MarcaEmpresa }) {
  const ruta = usePathname();
  const t = titulo ?? tituloDeRuta(ruta);
  return (
    <header className="vidrio relative z-[3] mx-auto grid max-w-[960px] grid-cols-[auto_1fr] items-center gap-y-3 rounded-[40px] border border-borde bg-header px-6 py-[22px] shadow-suave md:grid-cols-[1fr_auto_1fr]">
      <Marca empresa={empresa} />
      <h1 key={t} className="animate-ti col-span-2 row-start-2 m-0 justify-self-center text-[clamp(42px,6vw,68px)] font-normal leading-[1.05] tracking-[-0.02em] md:col-span-1 md:col-start-2 md:row-start-1">
        {t}
      </h1>
      <div className="flex items-center justify-end gap-2 md:col-start-3">{acciones}</div>
    </header>
  );
}
