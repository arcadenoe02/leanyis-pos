import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonAgregar, BotonDeseo } from "@/components/tienda/carrito";
import { FotoInclinable } from "@/components/tienda/foto-inclinable";
import { GuiaTallas } from "@/components/tienda/guia-tallas";
import { FotoPieza } from "@/components/tienda/foto-pieza";
import { MATERIALES, enlaceWhatsApp } from "@/lib/formato";
import { cargarTienda, estanteDe, piezaDeTienda } from "@/lib/tienda";

const cop = (v: number) => "$" + Math.round(v).toLocaleString("es-CO");

export async function generateMetadata({ params }: PageProps<"/t/[slug]/[codigo]">): Promise<Metadata> {
  const { slug, codigo } = await params;
  const t = await cargarTienda(slug);
  const p = t ? await piezaDeTienda(t.id, codigo) : null;
  return p ? { title: p.nombre, description: p.descripcion ?? undefined, openGraph: p.fotos[0] ? { images: [p.fotos[0]] } : undefined } : { title: "Pieza no disponible" };
}

export default async function Pieza({ params }: PageProps<"/t/[slug]/[codigo]">) {
  const { slug, codigo } = await params;
  const t = await cargarTienda(slug);
  if (!t) notFound();
  const p = await piezaDeTienda(t.id, codigo);
  if (!p) notFound();
  const filas: [string, string | null][] = [
    ["Material", MATERIALES[p.material]], ["Tipo", p.tipo], ["Kilataje / ley", p.kilataje],
    ["Peso", p.peso_gramos ? `${String(p.peso_gramos).replace(".", ",")} g` : null], ["Piedra", p.piedra],
    ["Quilates", p.quilates ? String(p.quilates).replace(".", ",") + " ct" : null], ["Certificado", p.certificado],
    ["Garantía", p.garantia_meses ? `${p.garantia_meses} meses` : null], ["Referencia", p.codigo],
  ];
  const estante = estanteDe(p);
  const pregunta = t.whatsapp ? enlaceWhatsApp(t.whatsapp, `Hola ${t.nombre}, me interesa la pieza ${p.nombre} (ref. ${p.codigo}). ¿Me das más información?`) : null;

  return (
    <div className="flex flex-col gap-5">
      <nav className="flex gap-2 text-sm text-muted" aria-label="Ruta">
        <Link href={`/t/${slug}#salon`} className="text-muted">Salón</Link><span>/</span>
        <Link href={`/t/${slug}/vitrina/${estante.slug}`} className="text-muted">{estante.nombre}</Link>
      </nav>
      <div className="grid gap-6 md:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-3">
          <FotoInclinable className="animate-bi aspect-square overflow-hidden rounded-[32px] border border-borde bg-card shadow-suave"><FotoPieza src={p.fotos[0]} alt={p.nombre} /></FotoInclinable>
          {p.fotos.length > 1 && (
            <div className="grid grid-cols-5 gap-2">
              {p.fotos.slice(1).map((f) => <a key={f} href={f} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-2xl border border-borde"><FotoPieza src={f} alt={p.nombre} /></a>)}
            </div>
          )}
        </div>
        <section className="animate-bi flex flex-col gap-4 rounded-[32px] border border-borde bg-card p-[clamp(20px,3vw,36px)] shadow-suave" style={{ animationDelay: ".08s" }}>
          <h1 className="m-0 text-[clamp(26px,3.4vw,40px)] font-light leading-tight tracking-[-0.01em]">{p.nombre}</h1>
          {t.mostrarPrecios ? <span className="text-[32px] font-light">{cop(p.precio)}</span> : <span className="text-muted">Precio por WhatsApp</span>}
          {p.descripcion && <p className="m-0 text-[15px] leading-relaxed text-muted">{p.descripcion}</p>}
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {filas.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex flex-col border-t border-line pt-2"><dt className="text-xs text-muted">{k}</dt><dd className="m-0">{v}</dd></div>
            ))}
          </dl>
          <span className="text-sm text-muted">{p.disponible > 0 ? (p.disponible === 1 ? "Pieza única disponible" : `${p.disponible} disponibles`) : "Agotada por ahora"}</span>
          <div className="flex flex-wrap gap-2">
            <BotonAgregar className="flex-1" pieza={{ id: p.id, codigo: p.codigo, nombre: p.nombre, precio: p.precio, foto: p.fotos[0] ?? null, disponible: p.disponible }} />
            <BotonDeseo className="size-11" pieza={{ id: p.id, codigo: p.codigo, nombre: p.nombre, precio: p.precio, foto: p.fotos[0] ?? null }} />
            {["anillos", "argollas"].includes(estante.slug) && <GuiaTallas />}
            {pregunta && <a href={pregunta} target="_blank" rel="noreferrer" className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-ghost-border px-5 text-sm text-text no-underline">Preguntar por WhatsApp</a>}
          </div>
        </section>
      </div>
    </div>
  );
}
