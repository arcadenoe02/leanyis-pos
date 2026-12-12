"use client";

import Link from "next/link";
import { useRef, type CSSProperties } from "react";
import { FotoPieza } from "@/components/tienda/foto-pieza";
import s from "./salon.module.css";

export type EstanteSalon = { slug: string; nombre: string; frase: string; cantidad: number; piezas: { foto: string | null; nombre: string }[] };

/** Salón con estantes-vitrina en 3D. El salón gira un poco con el puntero; cada estante abre su vitrina. */
export function Salon3D({ tienda, estantes }: { tienda: string; estantes: EstanteSalon[] }) {
  const ref = useRef<HTMLElement>(null);
  const marco = useRef(0);
  const mover = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(marco.current);
    marco.current = requestAnimationFrame(() => {
      ref.current?.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
      ref.current?.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
    });
  };
  const salir = () => { ref.current?.style.setProperty("--ry", "0deg"); ref.current?.style.setProperty("--rx", "0deg"); };
  const total = estantes.length + 1;
  const angulo = (i: number) => `${((i - (total - 1) / 2) * -7).toFixed(1)}deg`;

  return (
    <section ref={ref} className={`${s.salon} animate-bi`} onPointerMove={mover} onPointerLeave={salir} aria-label="Salón de la tienda">
      <div className={s.cabecera}>
        <div className="flex flex-col gap-1">
          <span className="text-xs uppercase tracking-[0.2em] text-muted">El salón</span>
          <h2 className="m-0 text-[clamp(24px,3vw,34px)] font-light tracking-[-0.01em]">Recorre nuestras vitrinas</h2>
        </div>
        <span className="text-sm text-muted">Toca un estante para entrar a su vitrina</span>
      </div>
      <div className={s.fila}>
        {estantes.map((e, i) => (
          <Link key={e.slug} href={`/t/${tienda}/vitrina/${e.slug}`} className={s.estante} style={{ "--ang": angulo(i) } as CSSProperties}
            aria-label={`${e.nombre}: ${e.cantidad} ${e.cantidad === 1 ? "pieza" : "piezas"}`}>
            <div className={s.mueble}>
              <div className={`${s.cara} ${s.fondo}`} />
              <div className={`${s.cara} ${s.lado} ${s.izq}`} />
              <div className={`${s.cara} ${s.lado} ${s.der}`} />
              <div className={`${s.cara} ${s.techo}`} />
              <div className={`${s.cara} ${s.piso}`} />
              <div className={`${s.cara} ${s.repisa} ${s.r1}`} />
              <div className={`${s.cara} ${s.repisa} ${s.r2}`} />
              {e.piezas.slice(0, 3).map((p, j) => (
                <span key={j} className={`${s.pieza} ${[s.p1, s.p2, s.p3][j]}`}><FotoPieza src={p.foto} alt={p.nombre} /></span>
              ))}
              <div className={`${s.cara} ${s.frente}`} />
            </div>
            <div className={s.zocalo} />
            <div className={s.placa}>
              <b>{e.nombre}</b>
              <span>{e.frase}</span>
              <span>{e.cantidad} {e.cantidad === 1 ? "pieza" : "piezas"}</span>
              <span className={s.entrar}>Entrar a la vitrina →</span>
            </div>
          </Link>
        ))}
        <Link href={`/t/${tienda}/tu-diseno`} className={s.estante} style={{ "--ang": angulo(estantes.length) } as CSSProperties} aria-label="Tu diseño: crea una joya única">
          <div className={s.mueble}>
            <div className={`${s.cara} ${s.fondo}`}>
              <div className={s.boceto}>
                <svg width="54" height="54" viewBox="0 0 100 100" fill="none" aria-hidden="true">
                  <g stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeDasharray="5 4">
                    <path d="M22 14 L78 14 L94 38 L50 90 L6 38 Z" /><path d="M6 38 L94 38 M36 14 L28 38 L50 90 L72 38 L64 14" />
                  </g>
                </svg>
                <span>Tu idea,<br />hecha joya</span>
              </div>
            </div>
            <div className={`${s.cara} ${s.lado} ${s.izq}`} />
            <div className={`${s.cara} ${s.lado} ${s.der}`} />
            <div className={`${s.cara} ${s.techo}`} />
            <div className={`${s.cara} ${s.piso}`} />
            <div className={`${s.cara} ${s.frente}`} />
          </div>
          <div className={s.zocalo} />
          <div className={s.placa}>
            <b>Tu diseño</b>
            <span>Sube tu idea y la creamos</span>
            <span>Pieza única</span>
            <span className={s.entrar}>Empezar mi diseño →</span>
          </div>
        </Link>
      </div>
    </section>
  );
}
