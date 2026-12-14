"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

// Estado compartido de la navegación en curso: a dónde va y desde dónde salió.
type Estado = { destino: string | null; desde: string | null };
let estado: Estado = { destino: null, desde: null };
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());
export function empezarNavegacion(destino: string, desde: string) {
  estado = { destino, desde };
  avisar();
}
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
const leer = () => estado;
const VACIO: Estado = { destino: null, desde: null };

/** Ruta que el menú debe marcar: la de destino mientras carga, o la actual. */
export function useRutaVisible() {
  const ruta = usePathname();
  const e = useSyncExternalStore(suscribir, leer, () => VACIO);
  const cargando = !!e.destino && e.desde === ruta && e.destino !== ruta;
  return { ruta: cargando ? e.destino! : ruta, cargando };
}

/** Barra dorada fina arriba mientras se carga una sección. Escucha los clics en enlaces internos. */
export function BarraNavegacion() {
  const ruta = usePathname();
  const { cargando } = useRutaVisible();

  useEffect(() => {
    const clic = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const a = (ev.target as HTMLElement | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname) return;
      empezarNavegacion(url.pathname, location.pathname);
    };
    document.addEventListener("click", clic, true);
    return () => document.removeEventListener("click", clic, true);
  }, []);

  return <div aria-hidden className={`barra-navegacion ${cargando ? "activa" : ""}`} key={cargando ? `c${ruta}` : "quieta"} />;
}
