"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Carne, type DatosCarne } from "./carne";
import css from "./carrusel.module.css";

export type ItemCarrusel = { clave: string; datos: DatosCarne; etiqueta: string; quitable?: boolean };
const MEMORIA = "carne:ultimo";

/** Carrusel 3D de carnés: uno grande al centro, los vecinos asomándose; flechas, teclado y deslizar. */
export function CarruselCarnes({ items, onElegir, onQuitar, ocupado }: {
  items: ItemCarrusel[]; onElegir: (clave: string) => void; onQuitar?: (clave: string) => void; ocupado?: boolean;
}) {
  const n = items.length;
  const [idx, setIdx] = useState(0);
  const inicio = useRef<number | null>(null);

  // Recuerda el último carné usado en este equipo
  useEffect(() => {
    const ultimo = localStorage.getItem(MEMORIA);
    const i = items.findIndex((it) => it.clave === ultimo);
    if (i <= 0) return;
    const id = setTimeout(() => setIdx(i), 0);
    return () => clearTimeout(id);
  }, [items]);

  const mover = useCallback((paso: number) => setIdx((i) => (i + paso + n) % n), [n]);
  const elegir = useCallback((i: number) => {
    const it = items[i];
    if (!it) return;
    localStorage.setItem(MEMORIA, it.clave);
    onElegir(it.clave);
  }, [items, onElegir]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); mover(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); mover(1); }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [mover]);

  const actual = items[idx];
  if (!actual) return null;

  return (
    <div className={css.carrusel}>
      <div className={css.escenario} role="group" aria-roledescription="carrusel" aria-label="Carnés de ingreso"
        onPointerDown={(e) => { inicio.current = e.clientX; }}
        onPointerUp={(e) => {
          if (inicio.current === null) return;
          const dx = e.clientX - inicio.current; inicio.current = null;
          if (Math.abs(dx) > 40) mover(dx < 0 ? 1 : -1);
        }}>
        {items.map((it, i) => {
          let d = i - idx;
          if (d > n / 2) d -= n;
          if (d < -n / 2) d += n;
          const visible = Math.abs(d) <= 2;
          return (
            <button key={it.clave} type="button" tabIndex={d === 0 ? 0 : -1} aria-hidden={d !== 0}
              aria-label={d === 0 ? `${it.etiqueta}: ${it.datos.nombre}` : undefined}
              className={`${css.slot} ${d === 0 ? css.actual : ""}`}
              style={{ ["--d" as string]: d, ["--a" as string]: Math.abs(d), visibility: visible ? "visible" : "hidden" } as CSSProperties}
              onClick={() => (d === 0 ? elegir(i) : setIdx(i))} disabled={ocupado}>
              <Carne datos={it.datos} grande />
            </button>
          );
        })}
        {n > 1 && (
          <>
            <button type="button" className={`${css.flecha} ${css.izq}`} onClick={() => mover(-1)} aria-label="Carné anterior">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <button type="button" className={`${css.flecha} ${css.der}`} onClick={() => mover(1)} aria-label="Carné siguiente">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </>
        )}
      </div>
      {n > 1 && (
        <div className={css.puntos} role="tablist" aria-label="Elegir carné">
          {items.map((it, i) => (
            <button key={it.clave} type="button" role="tab" aria-selected={i === idx} aria-label={it.datos.nombre}
              className={i === idx ? css.puntoActivo : ""} onClick={() => setIdx(i)} />
          ))}
        </div>
      )}
      <button type="button" className={css.ingresar} onClick={() => elegir(idx)} disabled={ocupado}>
        {ocupado ? "Un momento…" : actual.etiqueta}
      </button>
      {actual.quitable && onQuitar && (
        <button type="button" className={css.quitar} onClick={() => { onQuitar(actual.clave); setIdx(0); }}>Quitar este carné de este equipo</button>
      )}
      <span className={css.ayuda}>Usa las flechas, el teclado ← → o desliza para buscar tu carné.</span>
    </div>
  );
}
