"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { MODULOS } from "@/lib/permisos";
import { Marca, type MarcaEmpresa } from "@/components/logo";

const TITULOS_EXTRA: Record<string, string> = { "/plataforma": "Plataforma", "/seguridad": "Seguridad" };

export function tituloDeRuta(ruta: string) {
  if (TITULOS_EXTRA[ruta]) return TITULOS_EXTRA[ruta];
  const m = MODULOS.find((x) => ruta === x.ruta || ruta.startsWith(x.ruta + "/"));
  return m ? (m.id === "caja" ? "Caja" : m.id === "tienda" ? "Tienda" : m.etiqueta) : "Inicio";
}

const suscribirScroll = (cb: () => void) => { window.addEventListener("scroll", cb, { passive: true }); return () => window.removeEventListener("scroll", cb); };
// Histéresis: se compacta al pasar 120 px y solo se expande cerca del tope (< 16 px).
// Así el cambio de alto de la barra no hace que el scroll rebote entre los dos estados.
let compactaActual = false;
const leerCompacta = () => {
  const y = window.scrollY;
  if (!compactaActual && y > 120) compactaActual = true;
  else if (compactaActual && y < 16) compactaActual = false;
  return compactaActual;
};

/** Cabecera de vidrio flotante con título grande al centro. Queda fija al bajar y se compacta. */
export function Encabezado({ acciones, titulo, empresa }: { acciones: ReactNode; titulo?: string; empresa?: MarcaEmpresa }) {
  const ruta = usePathname();
  const t = titulo ?? tituloDeRuta(ruta);
  const compacta = useSyncExternalStore(suscribirScroll, leerCompacta, () => false);
  return (
    <header className={`vidrio sticky top-3 z-[30] mx-auto grid max-w-[960px] grid-cols-[auto_1fr] items-center gap-y-3 rounded-[40px] border border-borde bg-header px-6 shadow-suave transition-[padding] duration-300 md:grid-cols-[1fr_auto_1fr] ${compacta ? "py-2.5 !bg-[color-mix(in_srgb,var(--surface)_84%,transparent)]" : "py-[22px]"}`}>
      <Marca empresa={empresa} />
      <h1 key={t} className={`animate-ti col-span-2 w-max row-start-2 m-0 justify-self-center font-normal leading-[1.05] tracking-[-0.02em] transition-[font-size] duration-300 md:col-span-1 md:col-start-2 md:row-start-1 ${compacta ? "text-[clamp(26px,3vw,34px)] max-md:hidden" : "text-[clamp(42px,6vw,68px)]"}`}>
        {t}
        <span className="linea-titulo" aria-hidden="true" />
      </h1>
      <div className="flex items-center justify-end gap-2 md:col-start-3">{acciones}</div>
    </header>
  );
}
