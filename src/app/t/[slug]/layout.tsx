import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lampara } from "@/components/lampara-tema";
import { Marca } from "@/components/logo";
import { BotonCarrito, CarritoProvider, EnlaceDeseos, PanelCarrito } from "@/components/tienda/carrito";
import { enlaceWhatsApp } from "@/lib/formato";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";
import { cargarTienda } from "@/lib/tienda";

export async function generateMetadata({ params }: LayoutProps<"/t/[slug]">): Promise<Metadata> {
  const t = await cargarTienda((await params).slug);
  if (!t) return { title: "Tienda no disponible" };
  return { title: { default: t.nombre, template: `%s · ${t.nombre}` }, description: t.mensaje ?? `Catálogo en línea de ${t.nombre}` };
}

export default async function LayoutTienda({ params, children }: LayoutProps<"/t/[slug]">) {
  const t = await cargarTienda((await params).slug);
  if (!t) notFound();
  const asesoria = t.whatsapp ? enlaceWhatsApp(t.whatsapp, `Hola ${t.nombre}, quiero asesoría para elegir una joya.`) : null;
  return (
    <CarritoProvider slug={t.slug}>
      <header className="vidrio sticky top-3 z-30 mx-auto mt-3 flex w-[min(1220px,calc(100%-24px))] items-center justify-between gap-3 rounded-full border border-borde bg-panel px-4 py-2.5 shadow-suave">
        <Link href={`/t/${t.slug}`} className="text-text no-underline"><Marca empresa={{ nombre: t.nombre, slug: t.slug }} /></Link>
        <nav className="flex items-center gap-1 max-md:hidden" aria-label="Secciones de la tienda">
          <Link href={`/t/${t.slug}#salon`} className="rounded-full px-3 py-2 text-sm text-text no-underline hover:bg-chip">Vitrinas</Link>
          <Link href={`/t/${t.slug}/tu-diseno`} className="rounded-full px-3 py-2 text-sm text-text no-underline hover:bg-chip">Tu diseño</Link>
          <Link href={`/t/${t.slug}#catalogo`} className="rounded-full px-3 py-2 text-sm text-text no-underline hover:bg-chip">Catálogo</Link>
        </nav>
        <div className="flex items-center gap-2">
          {asesoria && (
            <a href={asesoria} target="_blank" rel="noreferrer" className="flex h-10 items-center gap-2 rounded-full border border-ghost-border px-4 text-sm text-text no-underline max-lg:hidden">
              Asesoría por WhatsApp
            </a>
          )}
          <EnlaceDeseos slug={t.slug} />
          <Lampara />
          <BotonCarrito />
        </div>
      </header>
      <main className="mx-auto w-[min(1220px,calc(100%-24px))] pb-16 pt-6">{children}</main>
      <footer className="mx-auto flex w-[min(1220px,calc(100%-24px))] flex-wrap justify-between gap-6 border-t border-line py-8 text-sm text-muted">
        <div className="flex flex-col gap-1">
          <span className="text-text">{t.nombre}</span>
          {t.sedes.map((s) => <span key={s.id}>{s.nombre}{s.direccion ? ` · ${s.direccion}` : ""}{s.ciudad ? `, ${s.ciudad}` : ""}</span>)}
        </div>
        <span className="self-end text-xs">Tienda hecha con {NOMBRE_PLATAFORMA}</span>
      </footer>
      {asesoria && (
        <a href={asesoria} target="_blank" rel="noreferrer" aria-label="Asesoría por WhatsApp"
          className="bg-teal fixed bottom-5 right-5 z-40 flex size-14 items-center justify-center rounded-full text-white shadow-suave sm:hidden">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" /></svg>
        </a>
      )}
      <PanelCarrito slug={t.slug} sedes={t.sedes.map(({ id, nombre }) => ({ id, nombre }))} whatsapp={t.whatsapp} mostrarPrecios={t.mostrarPrecios} envios={t.envios} pagoEnLinea={t.pagoEnLinea} />
    </CarritoProvider>
  );
}
