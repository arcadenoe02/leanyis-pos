import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BotonImprimir } from "@/components/boton-imprimir";
import { formatoCOP, formatoFecha } from "@/components/ui";
import { ESTADO_TALLER, METODOS, TIPOS_TALLER, horaCorta, type Metodo, type TipoTaller } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Comprobante de taller" };

/** Comprobante de recibido para impresora térmica de 80 mm. */
export default async function ReciboTaller({ params }: PageProps<"/recibo/taller/[id]">) {
  const s = await obtenerSesion();
  if (!s) redirect("/login");
  if (s.equipo.estado !== "ok") redirect("/acceso");
  const { id } = await params;
  const supabase = await crearClienteServidor();
  const { data: o } = await supabase.from("ordenes_taller")
    .select("*, pagos(metodo, monto, anulado, created_at), clientes(nombre, documento, telefono), sedes(nombre, direccion, telefono), empresas(nombre, nit)")
    .eq("id", id).maybeSingle();
  if (!o) notFound();
  const pagos = (o.pagos as { metodo: Metodo; monto: number; anulado: boolean; created_at: string }[]).filter((p) => !p.anulado);
  const pagado = pagos.reduce((a, p) => a + p.monto, 0);
  const emp = o.empresas as { nombre: string; nit: string | null };
  const sede = o.sedes as { nombre: string; direccion: string | null; telefono: string | null };
  const cli = o.clientes as { nombre: string; documento: string | null; telefono: string | null };

  return (
    <div className="mx-auto my-6 w-[80mm] bg-white p-4 font-mono text-[11px] leading-snug text-black print:my-0 print:p-0">
      <style>{`@media print { body { background: #fff !important } [aria-hidden=true] { display: none } @page { size: 80mm auto; margin: 3mm } }`}</style>
      <div className="text-center">
        <div className="text-base font-bold tracking-wide">{emp.nombre.toUpperCase()}</div>
        {emp.nit && <div>NIT {emp.nit}</div>}
        <div>{sede.nombre}{sede.direccion ? ` · ${sede.direccion}` : ""}</div>
        {sede.telefono && <div>Tel. {sede.telefono}</div>}
        <div className="my-2 border-y border-dashed border-black py-1 font-bold">ORDEN DE TALLER {o.numero}</div>
        <div>Recibido: {formatoFecha(o.created_at)} · {horaCorta(o.created_at)}</div>
        <div>Cliente: {cli.nombre}{cli.documento ? ` · ${cli.documento}` : ""}</div>
        {cli.telefono && <div>Cel. {cli.telefono}</div>}
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="font-bold">{TIPOS_TALLER[o.tipo as TipoTaller]}</div>
      <div>Pieza: {o.pieza}{o.peso_gramos ? ` (${String(o.peso_gramos).replace(".", ",")} g)` : ""}</div>
      <div>Trabajo: {o.trabajo}</div>
      {o.fecha_promesa && <div className="mt-1 font-bold">Entrega estimada: {formatoFecha(o.fecha_promesa)}</div>}
      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between text-sm font-bold"><span>VALOR</span><span>{formatoCOP(o.precio)}</span></div>
      {pagos.map((p, i) => (
        <div key={i} className="flex justify-between"><span>Abono {formatoFecha(p.created_at)} · {METODOS[p.metodo]}</span><span>{formatoCOP(p.monto)}</span></div>
      ))}
      <div className="flex justify-between font-bold"><span>SALDO</span><span>{formatoCOP(o.precio - pagado)}</span></div>
      <div className="mt-2">Estado: {ESTADO_TALLER[o.estado]?.texto ?? o.estado}</div>
      <div className="mt-3">Presenta este comprobante para recoger tu pieza. Las piezas no reclamadas en 90 días pueden generar cobro de bodegaje.</div>
      <div className="mt-6 border-t border-black pt-1 text-center">Firma del cliente</div>
      <div className="mt-4 flex justify-center"><BotonImprimir /></div>
    </div>
  );
}
