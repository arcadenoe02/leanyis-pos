"use client";

import Link from "next/link";
import { useRutaVisible } from "@/components/navegando";
import { useEffect, useRef, useState } from "react";
import type { Modulo } from "@/lib/permisos";
import { Icono } from "@/components/ui";

const activo = (ruta: string, m: Pick<Modulo, "ruta">) => ruta === m.ruta || ruta.startsWith(m.ruta + "/");

/** Barra lateral flotante (en móvil pasa debajo de la cabecera). */
export function Rail({ modulos }: { modulos: Pick<Modulo, "id" | "ruta" | "etiqueta" | "icono">[] }) {
  const { ruta } = useRutaVisible();
  if (!modulos.length) return null;
  const i = modulos.findIndex((m) => activo(ruta, m));
  return (
    <nav
      aria-label="Gestión"
      className="riel vidrio relative z-[6] mx-auto mt-3.5 flex w-max gap-1.5 rounded-[30px] border border-borde bg-rail p-1.5 min-[861px]:fixed min-[861px]:left-5 min-[861px]:top-1/2 min-[861px]:mt-0 min-[861px]:-translate-y-1/2 min-[861px]:flex-col"
    >
      {/* Gema dorada que se desliza hasta la sección activa */}
      {i >= 0 && <span aria-hidden="true" className="riel-oro" style={{ "--i": i } as React.CSSProperties} />}
      {modulos.map((m) => {
        const a = activo(ruta, m);
        return (
          <Link
            key={m.id}
            href={m.ruta}
            aria-label={m.etiqueta}
            aria-current={a ? "page" : undefined}
            className={`riel-item group relative z-[1] flex size-11 items-center justify-center rounded-full transition-colors duration-300 ${a ? "text-[#3b2a06]" : "text-rail-fg hover:bg-white/10"}`}
          >
            <Icono d={m.icono} size={18} />
            <span aria-hidden="true"
              className="vidrio pointer-events-none absolute left-[calc(100%+14px)] top-1/2 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-full border border-borde bg-header px-3.5 py-1.5 text-[13px] text-text opacity-0 shadow-suave transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 max-[860px]:hidden">
              {m.etiqueta}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export type Accion = { etiqueta: string; ruta: string; icono: string };

/** Dock inferior oscuro con botón + de acciones rápidas. */
export function Dock({ modulos, acciones }: { modulos: Pick<Modulo, "id" | "ruta" | "etiqueta">[]; acciones: Accion[] }) {
  const { ruta } = useRutaVisible();
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", cerrar);
    document.addEventListener("keydown", cerrar);
    return () => {
      document.removeEventListener("mousedown", cerrar);
      document.removeEventListener("keydown", cerrar);
    };
  }, [abierto]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-10 flex justify-center px-3">
      <div className="pointer-events-auto relative flex max-w-full items-center gap-1 rounded-[30px] border border-white/10 bg-[rgba(38,42,41,.86)] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,.28)] backdrop-blur-[24px]">
        <nav aria-label="Menú principal" className="ns flex min-w-0 gap-0.5 overflow-x-auto">
          {modulos.map((m) => {
            const a = activo(ruta, m);
            return (
              <Link
                key={m.id}
                href={m.ruta}
                aria-current={a ? "page" : undefined}
                className={`flex h-[42px] flex-none items-center whitespace-nowrap rounded-full px-4 text-sm no-underline transition-colors max-[860px]:px-[11px] max-[860px]:text-[13px] ${a ? "bg-[#2F6F6A] text-white dark:bg-[#2C807A]" : "text-[rgba(242,244,243,.85)] hover:text-white"}`}
              >
                {m.etiqueta}
              </Link>
            );
          })}
        </nav>
        {acciones.length > 0 && (
          <>
            <span aria-hidden="true" className="mx-1 h-6 w-px flex-none bg-white/20" />
            <div ref={ref} className="relative flex-none">
              {abierto && (
                <div className="animate-bi absolute -right-1.5 bottom-14 flex w-[230px] flex-col rounded-[22px] border border-white/10 bg-[rgba(38,42,41,.92)] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,.3)] backdrop-blur-[24px]">
                  {acciones.map((a) => (
                    <Link key={a.etiqueta} href={a.ruta} onClick={() => setAbierto(false)} className="flex h-11 items-center gap-3 rounded-2xl px-3 text-sm text-[#F2F4F3] no-underline hover:bg-white/10">
                      <span className="flex size-7 items-center justify-center rounded-full bg-white/10">
                        <Icono d={a.icono} size={14} />
                      </span>
                      {a.etiqueta}
                    </Link>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setAbierto((v) => !v)}
                aria-label="Acciones rápidas"
                aria-expanded={abierto}
                title="Acciones rápidas"
                className="flex size-[42px] items-center justify-center rounded-full border-[1.5px] border-white/55 bg-[#0E1110] p-0 text-white"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="transition-transform duration-300" style={{ transform: abierto ? "rotate(45deg)" : "none" }}>
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
