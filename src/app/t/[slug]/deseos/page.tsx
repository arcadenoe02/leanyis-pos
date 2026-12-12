import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListaDeseos } from "@/components/tienda/lista-deseos";
import { cargarTienda } from "@/lib/tienda";

export const metadata: Metadata = { title: "Mis deseos", robots: { index: false } };

export default async function Deseos({ params }: PageProps<"/t/[slug]/deseos">) {
  const t = await cargarTienda((await params).slug);
  if (!t) notFound();
  return <ListaDeseos slug={t.slug} tienda={t.nombre} mostrarPrecios={t.mostrarPrecios} />;
}
