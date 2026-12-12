import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormDiseno } from "@/components/tienda/form-diseno";
import { cargarTienda } from "@/lib/tienda";

export const metadata: Metadata = { title: "Tu diseño" };

export default async function TuDiseno({ params, searchParams }: PageProps<"/t/[slug]/tu-diseno">) {
  const { slug } = await params;
  const { pieza } = (await searchParams) as Record<string, string>;
  const t = await cargarTienda(slug);
  if (!t) notFound();
  return (
    <div className="flex flex-col gap-5">
      <Link href={`/t/${slug}`} className="self-start text-sm text-muted">← Volver a la tienda</Link>
      <div className="grid items-start gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="inv animate-bi flex flex-col gap-4 rounded-[32px] p-[clamp(24px,3.4vw,44px)] lg:sticky lg:top-24">
          <span className="text-xs uppercase tracking-[0.2em] text-inv-muted">Taller de {t.nombre}</span>
          <h1 className="m-0 text-[clamp(32px,4.4vw,52px)] font-light leading-[1.02] tracking-[-0.02em]">Tu diseño,<br />hecho joya</h1>
          <p className="m-0 max-w-[460px] text-[15px] leading-relaxed text-inv-muted">
            Una foto que viste, un boceto en una servilleta o la joya de tu abuela que quieres transformar. Cuéntanos tu idea y nuestro taller te propone el diseño y el precio, sin compromiso.
          </p>
          <ol className="m-0 flex list-none flex-col gap-3 p-0 text-sm">
            {[["Tu idea", "Imágenes y detalles en 4 pasos cortos"], ["Propuesta", "Te escribimos por WhatsApp con diseño y cotización"], ["Taller", "La fabricamos a tu medida con garantía"]].map(([a, b], i) => (
              <li key={a} className="flex items-start gap-3">
                <span className="flex size-8 flex-none items-center justify-center rounded-full border border-inv-muted text-xs">{i + 1}</span>
                <span className="flex flex-col"><b className="font-medium">{a}</b><span className="text-inv-muted">{b}</span></span>
              </li>
            ))}
          </ol>
        </section>
        <FormDiseno slug={slug} whatsapp={t.whatsapp} piezaInicial={pieza ?? ""} />
      </div>
    </div>
  );
}
