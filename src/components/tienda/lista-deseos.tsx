"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useCarrito } from "@/components/tienda/carrito";
import { FotoPieza } from "@/components/tienda/foto-pieza";

const cop = (v: number) => "$" + Math.round(v).toLocaleString("es-CO");
const suscribirse = () => () => {};

/** Lista de deseos guardada en el navegador, para comprar después o pasársela a quien te va a regalar. */
export function ListaDeseos({ slug, tienda, mostrarPrecios }: { slug: string; tienda: string; mostrarPrecios: boolean }) {
  const { deseos, alternarDeseo, agregar } = useCarrito();
  const montado = useSyncExternalStore(suscribirse, () => true, () => false);
  if (!montado) return null;
  const origen = typeof window !== "undefined" ? window.location.origin : "";
  const texto = `Mi lista de deseos en ${tienda} 💚\n` + deseos.map((d) => `• ${d.nombre}: ${origen}/t/${slug}/${d.codigo.toLowerCase()}`).join("\n");
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[clamp(28px,4vw,42px)] font-light tracking-[-0.02em]">Mis deseos</h1>
          <span className="text-sm text-muted">Guarda las piezas que te enamoran y compártelas con quien te quiere consentir.</span>
        </div>
        {deseos.length > 0 && (
          <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className="bg-teal inline-flex h-11 items-center rounded-full px-5 text-sm font-medium text-white no-underline">
            Compartir mi lista por WhatsApp
          </a>
        )}
      </div>
      {deseos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[32px] border border-borde bg-card p-12 text-center shadow-suave">
          <span className="text-muted">Aún no guardas piezas. Toca el corazón en cualquier joya.</span>
          <Link href={`/t/${slug}#salon`} className="bg-teal inline-flex h-11 items-center rounded-full px-5 text-sm font-medium text-white no-underline">Ir a las vitrinas</Link>
        </div>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
          {deseos.map((p) => (
            <article key={p.id} className="animate-bi flex items-center gap-4 rounded-[24px] border border-borde bg-card p-3 shadow-suave">
              <Link href={`/t/${slug}/${p.codigo.toLowerCase()}`} className="size-20 flex-none overflow-hidden rounded-2xl"><FotoPieza src={p.foto} alt={p.nombre} /></Link>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link href={`/t/${slug}/${p.codigo.toLowerCase()}`} className="truncate text-sm font-medium text-text no-underline">{p.nombre}</Link>
                {mostrarPrecios && <span className="text-sm text-muted">{cop(p.precio)}</span>}
                <span className="flex gap-2 pt-1">
                  <button type="button" onClick={() => agregar({ ...p, disponible: 5 })} className="h-8 rounded-full border border-ghost-border bg-transparent px-3 text-xs text-text">Agregar al pedido</button>
                  <button type="button" onClick={() => alternarDeseo(p)} className="h-8 rounded-full border-0 bg-transparent px-2 text-xs text-muted">Quitar</button>
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
