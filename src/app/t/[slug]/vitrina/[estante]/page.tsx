import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuiaTallas } from "@/components/tienda/guia-tallas";
import { TarjetaVitrina } from "@/components/tienda/tarjeta-vitrina";
import v from "@/components/tienda/vitrina.module.css";
import { MATERIALES, type Material } from "@/lib/formato";
import { ESTANTES, agruparPorEstante, cargarTienda, detallePieza, piezasDeTienda } from "@/lib/tienda";

const cop = (v: number) => "$" + Math.round(v).toLocaleString("es-CO");

export async function generateMetadata({ params }: PageProps<"/t/[slug]/vitrina/[estante]">): Promise<Metadata> {
  const { estante } = await params;
  const e = ESTANTES.find((x) => x.slug === estante);
  return { title: e ? `Vitrina de ${e.nombre.toLowerCase()}` : "Vitrina" };
}

export default async function Vitrina({ params, searchParams }: PageProps<"/t/[slug]/vitrina/[estante]">) {
  const { slug, estante } = await params;
  const { m } = (await searchParams) as Record<string, string>;
  const t = await cargarTienda(slug);
  if (!t) notFound();
  const grupos = agruparPorEstante(await piezasDeTienda(t.id));
  const pos = grupos.findIndex((g) => g.estante.slug === estante);
  if (pos < 0) notFound();
  const { estante: e, piezas: todas } = grupos[pos];
  const materiales = [...new Set(todas.map((p) => p.material))] as Material[];
  const piezas = todas.filter((p) => !m || p.material === m);
  const anterior = grupos[(pos - 1 + grupos.length) % grupos.length].estante;
  const siguiente = grupos[(pos + 1) % grupos.length].estante;
  const base = `/t/${slug}/vitrina/${e.slug}`;
  const chip = (activo: boolean) => `inline-flex h-9 items-center rounded-full border px-4 text-sm no-underline ${activo ? "border-white/60 bg-white/15 text-white" : "border-white/20 text-[#eef3f1]"}`;

  return (
    <div className="flex flex-col gap-5">
      <nav className="flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Vitrinas">
        <Link href={`/t/${slug}#salon`} className="text-muted">← Volver al salón</Link>
        {grupos.length > 1 && (
          <span className="flex gap-2">
            <Link href={`/t/${slug}/vitrina/${anterior.slug}`} className="rounded-full border border-ghost-border px-3 py-1.5 text-text no-underline">← {anterior.nombre}</Link>
            <Link href={`/t/${slug}/vitrina/${siguiente.slug}`} className="rounded-full border border-ghost-border px-3 py-1.5 text-text no-underline">{siguiente.nombre} →</Link>
          </span>
        )}
      </nav>

      <section className={`${v.vitrina} animate-bi`} aria-label={`Vitrina de ${e.nombre}`}>
        <div className="relative z-[5] mb-7 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-[0.2em] text-white/55">Vitrina</span>
            <h1 className="m-0 text-[clamp(30px,4.4vw,48px)] font-light leading-none tracking-[-0.02em]">{e.nombre}</h1>
            <span className="text-sm text-white/60">{e.frase} · {todas.length} {todas.length === 1 ? "pieza" : "piezas"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {materiales.length > 1 && (
              <>
                <Link href={base} className={chip(!m)}>Todo</Link>
                {materiales.map((mat) => <Link key={mat} href={`${base}?m=${mat}`} className={chip(m === mat)}>{MATERIALES[mat]}</Link>)}
              </>
            )}
            {["anillos", "argollas"].includes(e.slug) && <GuiaTallas claro />}
          </div>
        </div>
        <div className={v.rejilla}>
          {piezas.map((p, i) => (
            <TarjetaVitrina key={p.id} retraso={Math.min(i, 10) * 0.05} href={`/t/${slug}/${p.codigo.toLowerCase()}`} detalle={detallePieza(p)}
              precio={t.mostrarPrecios ? cop(p.precio) : "Precio por WhatsApp"}
              pieza={{ id: p.id, codigo: p.codigo, nombre: p.nombre, precio: p.precio, foto: p.fotos[0] ?? null, disponible: p.disponible }} />
          ))}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-borde bg-card px-6 py-5 shadow-suave">
        <span className="text-sm">¿No encuentras la pieza exacta? <span className="text-muted">La diseñamos contigo.</span></span>
        <Link href={`/t/${slug}/tu-diseno?pieza=${encodeURIComponent(e.nombre)}`} className="bg-teal inline-flex h-10 items-center rounded-full px-5 text-sm font-medium text-white no-underline">Diseñar mi joya</Link>
      </section>
    </div>
  );
}
