import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Boton, Campo, Pildora, Selector, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { anularVenta, marcarEntregado, registrarAbono } from "@/lib/acciones/ventas";
import { ESTADO_VENTA, METODOS, enlaceWhatsApp, hoyBogota, type Metodo } from "@/lib/formato";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Plan separe" };

export default async function DetalleSepare({ params }: PageProps<"/separe/[id]">) {
  const s = await exigirModulo("separe");
  const { id } = await params;
  const supabase = await crearClienteServidor();
  const { data: v } = await supabase.from("ventas")
    .select("*, venta_items(id, descripcion, codigo, cantidad, total), pagos(id, metodo, monto, anulado, created_at), clientes(nombre, documento, telefono)")
    .eq("id", id).eq("tipo", "separe").maybeSingle();
  if (!v) notFound();
  const pagos = (v.pagos as { id: string; metodo: Metodo; monto: number; anulado: boolean; created_at: string }[]).filter((p) => !p.anulado)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const pagado = pagos.reduce((a, p) => a + p.monto, 0);
  const saldo = v.total - pagado;
  const cli = v.clientes as { nombre: string; documento: string | null; telefono: string | null } | null;
  const items = v.venta_items as { id: number; descripcion: string; codigo: string; cantidad: number; total: number }[];
  const vencido = v.estado === "separe_activo" && v.vence_el < hoyBogota();
  const pct = Math.round((pagado / Math.max(v.total, 1)) * 100);
  const nombre = cli?.nombre.split(" ")[0] ?? "";
  const recordatorio = vencido
    ? `Hola ${nombre}, te escribimos de ${s.empresa.nombre}. Tu plan separe ${v.numero} venció el ${formatoFecha(v.vence_el)} y tiene un saldo de ${formatoCOP(saldo)}. ¿Te ayudamos a completarlo?`
    : `Hola ${nombre}, te escribimos de ${s.empresa.nombre}. Tu plan separe ${v.numero} lleva ${formatoCOP(pagado)} abonados; el saldo es ${formatoCOP(saldo)} y vence el ${formatoFecha(v.vence_el)}. ¡Tu pieza te espera!`;
  const esAdmin = ["superadmin", "admin"].includes(s.perfil.rol);

  return (
    <div className="flex flex-col gap-5">
      <Link href="/separe" className="self-start text-sm text-muted">← Todos los separes</Link>
      <div className="flex flex-wrap items-start gap-4">
        <section className="inv animate-bi flex flex-[1_1_300px] flex-col gap-3 rounded-3xl p-5">
          <span className="flex items-start justify-between gap-2">
            <span className="flex flex-col"><span className="text-lg font-medium">{cli?.nombre}</span><span className="font-mono text-xs text-inv-muted">{v.numero}</span></span>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs">{vencido ? "Vencido" : ESTADO_VENTA[v.estado]?.texto}</span>
          </span>
          <span className="text-[34px] font-light">{formatoCOP(saldo)}<span className="text-sm text-inv-muted"> de saldo</span></span>
          <div className="h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance del pago">
            <div className="h-full rounded-full bg-[#6FC7BF]" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-xs text-inv-muted">{formatoCOP(pagado)} abonados de {formatoCOP(v.total)} · vence el {formatoFecha(v.vence_el)}</span>
          <div className="flex flex-wrap gap-2">
            {cli?.telefono && v.estado === "separe_activo" && (
              <a href={enlaceWhatsApp(cli.telefono, recordatorio)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-full bg-[#2C807A] px-4 text-sm text-white no-underline">Recordar por WhatsApp</a>
            )}
            <Link href={`/recibo/${v.id}`} target="_blank" className="inline-flex h-10 items-center rounded-full border border-white/30 px-4 text-sm text-inv-text no-underline">Imprimir estado</Link>
          </div>
        </section>

        <Tarjeta delay={0.08} className="flex-[1_1_320px]">
          {v.estado === "separe_activo" ? (
            <>
              <TituloTarjeta titulo="Registrar abono" sub="Entra a la caja abierta de tu sede" />
              <FormAccion accion={registrarAbono} boton="Registrar abono" deshabilitado={!s.puedeEscribir}>
                <input type="hidden" name="venta_id" value={v.id} />
                <div className="grid grid-cols-2 gap-3">
                  <Selector etiqueta="Medio de pago" name="metodo" defaultValue="efectivo">
                    {Object.entries(METODOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                  </Selector>
                  <Campo etiqueta="Monto" name="monto" type="number" min="1" max={saldo} required defaultValue={saldo} />
                  <Campo etiqueta="Recibido (efectivo)" name="recibido" type="number" min="0" />
                  <Campo etiqueta="Referencia" name="referencia" />
                </div>
              </FormAccion>
            </>
          ) : v.estado === "separe_completado" && !v.entregado_at ? (
            <>
              <TituloTarjeta titulo="¡Pagado por completo!" sub="Entrega la pieza y márcala como entregada" />
              <form action={marcarEntregado.bind(null, v.id)}><Boton type="submit" disabled={!s.puedeEscribir}>Marcar como entregado</Boton></form>
            </>
          ) : (
            <TituloTarjeta titulo={v.entregado_at ? `Entregado el ${formatoFecha(v.entregado_at)}` : "Separe cancelado"} sub={v.anulada_motivo ?? undefined} />
          )}
        </Tarjeta>
      </div>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        <Tarjeta delay={0.14}>
          <TituloTarjeta titulo="Piezas apartadas" />
          {items.map((i) => (
            <div key={i.id} className="flex justify-between border-t border-line py-2.5 text-sm"><span className="flex flex-col"><span className="font-medium">{i.descripcion}</span><span className="font-mono text-xs text-muted">{i.codigo} · {i.cantidad} und</span></span><span>{formatoCOP(i.total)}</span></div>
          ))}
        </Tarjeta>
        <Tarjeta delay={0.2}>
          <TituloTarjeta titulo="Abonos" sub={`${pagos.length} pagos`} />
          {pagos.map((p) => (
            <div key={p.id} className="flex justify-between border-t border-line py-2.5 text-sm"><span className="flex flex-col"><span>{METODOS[p.metodo]}</span><span className="text-xs text-muted">{formatoFecha(p.created_at)}</span></span><Pildora tono="ok">{formatoCOP(p.monto)}</Pildora></div>
          ))}
        </Tarjeta>
      </div>

      {esAdmin && !v.entregado_at && v.estado !== "separe_cancelado" && (
        <Tarjeta delay={0.26}>
          <TituloTarjeta titulo="Cancelar separe" sub="Las piezas vuelven al inventario. Los abonos quedan registrados para devolución o saldo a favor." />
          <FormAccion accion={anularVenta} boton="Cancelar separe" deshabilitado={!s.puedeEscribir}>
            <input type="hidden" name="venta_id" value={v.id} />
            <Campo etiqueta="Motivo" name="motivo" required placeholder="El cliente desistió, venció sin abonos…" />
          </FormAccion>
        </Tarjeta>
      )}
    </div>
  );
}
