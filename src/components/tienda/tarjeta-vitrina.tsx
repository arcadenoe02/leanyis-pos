"use client";

import Link from "next/link";
import { useRef } from "react";
import { BotonAgregar, BotonDeseo } from "@/components/tienda/carrito";
import { FotoPieza } from "@/components/tienda/foto-pieza";
import s from "./vitrina.module.css";

type Props = {
  href: string; detalle: string; precio: string | null;
  pieza: { id: string; codigo: string; nombre: string; precio: number; foto: string | null; disponible: number };
  retraso?: number;
};

/** Joya sobre su pedestal: se inclina hacia el puntero y el brillo sigue al cursor. */
export function TarjetaVitrina({ href, detalle, precio, pieza, retraso = 0 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mover = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const st = ref.current.style;
    st.setProperty("--ty", `${((x - 0.5) * 16).toFixed(1)}deg`);
    st.setProperty("--tx", `${((0.5 - y) * 12).toFixed(1)}deg`);
    st.setProperty("--gx", `${(x * 100).toFixed(0)}%`);
    st.setProperty("--gy", `${(y * 100).toFixed(0)}%`);
  };
  const salir = () => { const st = ref.current?.style; st?.setProperty("--ty", "0deg"); st?.setProperty("--tx", "0deg"); };
  const deseo = { id: pieza.id, codigo: pieza.codigo, nombre: pieza.nombre, precio: pieza.precio, foto: pieza.foto };

  return (
    <article ref={ref} className={`${s.tarjeta} animate-bi`} style={{ animationDelay: `${retraso}s` }} onPointerMove={mover} onPointerLeave={salir}>
      <Link href={href} className={s.escenario} aria-label={pieza.nombre}>
        <span className={s.luz} />
        <span className={s.pedestal} />
        <span className={s.joya}><FotoPieza src={pieza.foto} alt={pieza.nombre} /></span>
        {pieza.disponible <= 0 && <span className={s.agotada}>Agotada</span>}
      </Link>
      <div className={s.info}>
        <Link href={href}>{pieza.nombre}</Link>
        <small>{detalle}</small>
        {precio && <span className={s.precio}>{precio}</span>}
      </div>
      <div className="flex items-center justify-center gap-2">
        <BotonAgregar className="h-10 px-4 text-xs" pieza={pieza} />
        <BotonDeseo pieza={deseo} className="!border-white/25" />
      </div>
    </article>
  );
}
