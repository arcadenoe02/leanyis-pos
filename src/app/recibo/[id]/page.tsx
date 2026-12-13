import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BotonImprimir } from "@/components/boton-imprimir";
import { formatoCOP, formatoFecha } from "@/components/ui";
import { ESTADO_VENTA, METODOS, horaCorta, type Metodo } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Comprobante" };

/** Comprobante para impresora térmica de 80 mm. La factura electrónica DIAN llega en la fase 4. */
export default async function Recibo({ params }: PageProps<"/recibo/[id]">) {
  const s = await obtenerSesion();
  if (!s) redirect("/login");
  if (s.equipo.estado !== "ok") redirect("/acceso");
  const { id } = await params;
  const supabase = await crearClienteServidor();
  const { data: v } = await supabase.from("ventas")
    .select("*, venta_items(*), pagos(metodo, monto, recibido, es_abono, anulado, created_at), clientes(nombre, documento, telefono), sedes(nombre, direccion, telefono), empresas(nombre, nit), documentos_dian(prefijo, numero, estado, cufe, qr_url, ambiente)")
    .eq("id", id).maybeSingle();
  if (!v) notFound();
  const pagos = (v.pagos as { metodo: Metodo; monto: number; recibido: number | null; anulado: boolean; created_at: string }[]).filter((p) => !p.anulado);
  const pagado = pagos.reduce((a, p) => a + p.monto, 0);
  const items = v.venta_items as { id: number; descripcion: string; codigo: string; cantidad: number; precio_unitario: number; descuento: number; total: number }[];
  const emp = v.empresas as { nombre: string; nit: string | null };
  const sede = v.sedes as { nombre: string; direccion: string | null; telefono: string | null };
  const cli = v.clientes as { nombre: string; documento: string | null } | null;
  const docs = v.documentos_dian as unknown as { prefijo: string | null; numero: number; estado: string; cufe: string | null; qr_url: string | null; ambiente: string } | { prefijo: string | null; numero: number; estado: string; cufe: string | null; qr_url: string | null; ambiente: string }[] | null;
  const doc = Array.isArray(docs) ? docs[0] : docs;

  return (
    <div className="mx-auto my-6 w-[80mm] bg-white p-4 font-mono text-[11px] leading-snug text-black print:my-0 print:p-0">
      <style>{`@media print { body { background: #fff !important } [aria-hidden=true] { display: none } @page { size: 80mm auto; margin: 3mm } }`}</style>
      <div className="text-center">
        <div className="text-base font-bold tracking-wide">{emp.nombre.toUpperCase()}</div>
        {emp.nit && <div>NIT {emp.nit}</div>}
        <div>{sede.nombre}{sede.direccion ? ` · ${sede.direccion}` : ""}</div>
        {sede.telefono && <div>Tel. {sede.telefono}</div>}
        <div className="my-2 border-y border-dashed border-black py-1 font-bold">
          {v.tipo === "separe" ? "PLAN SEPARE" : "COMPROBANTE DE VENTA"} {v.numero}
        </div>
        <div>{formatoFecha(v.created_at)} · {horaCorta(v.created_at)}</div>
        {cli && <div>Cliente: {cli.nombre}{cli.documento ? ` · ${cli.documento}` : ""}</div>}
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      {items.map((it) => (
        <div key={it.id} className="mb-1">
          <div>{it.descripcion}</div>
          <div className="flex justify-between"><span>{it.cantidad} × {formatoCOP(it.precio_unitario)} · {it.codigo}</span><span>{formatoCOP(it.precio_unitario * it.cantidad)}</span></div>
          {it.descuento > 0 && <div className="flex justify-between"><span>Descuento</span><span>−{formatoCOP(it.descuento)}</span></div>}
        </div>
      ))}
      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between text-sm font-bold"><span>TOTAL</span><span>{formatoCOP(v.total)}</span></div>
      <div className="flex justify-between"><span>IVA incluido</span><span>{formatoCOP(v.iva)}</span></div>
      <div className="my-2 border-t border-dashed border-black" />
      {pagos.map((p, i) => (
        <div key={i} className="flex justify-between"><span>{v.tipo === "separe" ? `Abono ${formatoFecha(p.created_at)} · ` : ""}{METODOS[p.metodo]}</span><span>{formatoCOP(p.monto)}</span></div>
      ))}
      {v.tipo === "separe" && (
        <>
          <div className="flex justify-between font-bold"><span>SALDO</span><span>{formatoCOP(v.total - pagado)}</span></div>
          {v.vence_el && <div>Vence: {formatoFecha(v.vence_el)}</div>}
          <div className="mt-2">La pieza queda apartada hasta completar el pago dentro del plazo.</div>
        </>
      )}
      <div className="mt-2">Estado: {ESTADO_VENTA[v.estado]?.texto ?? v.estado}</div>
      <div className="mt-3 text-center">¡Gracias por tu compra!</div>
      {doc?.estado === "aceptado" && doc.cufe ? (
        <div className="mt-2 break-all text-center text-[9px]">
          <div className="font-bold">DOCUMENTO EQUIVALENTE POS ELECTRÓNICO {doc.prefijo ?? ""}{doc.numero}{doc.ambiente === "pruebas" ? " (PRUEBAS)" : ""}</div>
          <div>CUDE: {doc.cufe}</div>
          {doc.qr_url && <div>Consulta: {doc.qr_url}</div>}
        </div>
      ) : (
        <div className="mt-1 text-center text-[9px]">Comprobante interno{doc ? ` · documento electrónico ${doc.prefijo ?? ""}${doc.numero} en trámite` : ""}.</div>
      )}
      <div className="mt-4 flex justify-center"><BotonImprimir /></div>
    </div>
  );
}
