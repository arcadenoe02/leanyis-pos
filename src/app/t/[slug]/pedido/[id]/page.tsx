import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { aplicarTransaccionPedido } from "@/lib/pagos-tienda";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { cargarTienda, llavesWompi } from "@/lib/tienda";
import { consultarTransaccion } from "@/lib/wompi";
import { enlaceWhatsApp } from "@/lib/formato";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false } };
const cop = (v: number) => "$" + Math.round(v).toLocaleString("es-CO");

/** Retorno desde Wompi. El estado se confirma consultando la transacción a Wompi, nunca por la URL. */
export default async function Pedido({ params, searchParams }: PageProps<"/t/[slug]/pedido/[id]">) {
  const { slug, id } = await params;
  const { id: tx } = (await searchParams) as Record<string, string>;
  const t = await cargarTienda(slug);
  if (!t || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = crearClienteAdmin();
  const leer = async () => (await db.from("pedidos_tienda").select("id, empresa_id, numero, total, forma_pago, pago_estado, entrega").eq("id", id).maybeSingle()).data;
  let p = await leer();
  if (!p || p.empresa_id !== t.id) notFound();

  if (tx && p.pago_estado !== "aprobado") {
    const llaves = await llavesWompi(t.id);
    const datos = llaves ? await consultarTransaccion(llaves.llave_publica, tx) : null;
    if (datos) { await aplicarTransaccionPedido(t.id, datos).catch(() => null); p = (await leer()) ?? p; }
  }
  const estado = p.pago_estado ?? "pendiente";
  const wa = t.whatsapp ? enlaceWhatsApp(t.whatsapp, `Hola ${t.nombre}, hice el pedido ${p.numero} en la tienda en línea.`) : null;
  const textos: Record<string, [string, string]> = {
    aprobado: ["¡Pago aprobado!", `Tus piezas quedaron apartadas. Te escribiremos por WhatsApp para coordinar ${p.entrega === "envio" ? "el envío" : "la entrega en tienda"}.`],
    rechazado: ["El pago no se completó", "Wompi no aprobó la transacción. Puedes intentarlo de nuevo desde la tienda o escribirnos para pagar de otra forma."],
    pendiente: ["Estamos confirmando tu pago", "Wompi aún no nos confirma la transacción. Esto puede tardar unos minutos; actualiza esta página en un momento."],
  };
  const [titulo, texto] = textos[estado] ?? textos.pendiente;

  return (
    <section className="animate-bi mx-auto flex w-full max-w-[560px] flex-col items-center gap-4 rounded-[32px] border border-borde bg-card p-10 text-center shadow-suave">
      <span className={`flex size-16 items-center justify-center rounded-full text-2xl ${estado === "aprobado" ? "bg-teal-soft text-teal-ink" : estado === "rechazado" ? "bg-bad-bg text-bad-fg" : "bg-chip text-muted"}`} aria-hidden="true">
        {estado === "aprobado" ? "✓" : estado === "rechazado" ? "!" : "…"}
      </span>
      <h1 className="m-0 text-2xl font-light">{titulo}</h1>
      <p className="m-0 text-sm text-muted">{texto}</p>
      <p className="m-0 text-sm">Pedido <b className="font-mono">{p.numero}</b> · {cop(p.total)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {estado === "pendiente" && <Link href={`/t/${slug}/pedido/${id}${tx ? `?id=${encodeURIComponent(tx)}` : ""}`} className="inline-flex h-11 items-center rounded-full border border-ghost-border px-5 text-sm text-text no-underline">Actualizar</Link>}
        {wa && <a href={wa} target="_blank" rel="noreferrer" className="bg-teal inline-flex h-11 items-center rounded-full px-5 text-sm font-medium text-white no-underline">Escribir por WhatsApp</a>}
        <Link href={`/t/${slug}`} className="inline-flex h-11 items-center rounded-full border border-ghost-border px-5 text-sm text-text no-underline">Volver a la tienda</Link>
      </div>
    </section>
  );
}
