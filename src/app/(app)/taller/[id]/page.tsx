import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Campo, Pildora, Selector, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { actualizarOrden, avanzarOrden, cobrarOrden } from "@/lib/acciones/taller";
import { ESTADO_TALLER, METODOS, TIPOS_TALLER, enlaceWhatsApp, hoyBogota, type Metodo, type TipoTaller } from "@/lib/formato";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Orden de taller" };

const SIGUIENTE: Record<string, { estado: string; texto: string } | undefined> = {
  recibida: { estado: "en_proceso", texto: "Enviar al taller" },
  en_proceso: { estado: "lista", texto: "Marcar como lista" },
  lista: { estado: "entregada", texto: "Entregar al cliente" },
};

export default async function DetalleOrden({ params }: PageProps<"/taller/[id]">) {
  const s = await exigirModulo("taller");
  const { id } = await params;
  const supabase = await crearClienteServidor();
  const { data: o } = await supabase.from("ordenes_taller")
    .select("*, clientes(id, nombre, telefono, acepta_mensajes), sedes(nombre), pagos(id, metodo, monto, anulado, created_at)")
    .eq("id", id).maybeSingle();
  if (!o) notFound();
  const cli = o.clientes as { id: string; nombre: string; telefono: string | null; acepta_mensajes: boolean };
  const pagos = (o.pagos as { id: string; metodo: Metodo; monto: number; anulado: boolean; created_at: string }[]).filter((p) => !p.anulado)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const pagado = pagos.reduce((a, p) => a + p.monto, 0);
  const saldo = o.precio - pagado;
  const abierta = !["entregada", "cancelada"].includes(o.estado);
  const atrasada = abierta && o.estado !== "lista" && !!o.fecha_promesa && o.fecha_promesa < hoyBogota();
  const sig = SIGUIENTE[o.estado];
  const esAdmin = ["superadmin", "admin"].includes(s.perfil.rol);
  const nombre = cli.nombre.split(" ")[0];
  const sede = (o.sedes as { nombre: string }).nombre;
  const mensaje = o.estado === "lista"
    ? `Hola ${nombre}, te escribimos de ${s.empresa.nombre}. ¡Tu ${o.pieza.toLowerCase()} ya está lista! Puedes recogerla en ${sede}.${saldo > 0 ? ` Saldo pendiente: ${formatoCOP(saldo)}.` : ""} Orden ${o.numero}.`
    : `Hola ${nombre}, te escribimos de ${s.empresa.nombre} sobre tu orden ${o.numero} (${o.pieza}). Estado: ${ESTADO_TALLER[o.estado].texto.toLowerCase()}${o.fecha_promesa ? `, entrega estimada el ${formatoFecha(o.fecha_promesa)}` : ""}.`;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/taller" className="self-start text-sm text-muted">← Todas las órdenes</Link>
      <div className="flex flex-wrap items-start gap-4">
        <section className="inv animate-bi flex flex-[1_1_300px] flex-col gap-3 rounded-3xl p-5">
          <span className="flex items-start justify-between gap-2">
            <span className="flex flex-col"><span className="text-lg font-medium">{TIPOS_TALLER[o.tipo as TipoTaller]} · {o.pieza}</span><span className="font-mono text-xs text-inv-muted">{o.numero} · {sede}</span></span>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs">{atrasada ? "Atrasada" : ESTADO_TALLER[o.estado].texto}</span>
          </span>
          <span className="text-sm">{o.trabajo}</span>
          <span className="texto-oro text-[34px] font-light">{formatoCOP(saldo)}<span className="text-sm text-inv-muted"> de saldo</span></span>
          <span className="text-xs text-inv-muted">
            Valor {formatoCOP(o.precio)} · pagado {formatoCOP(pagado)}{o.peso_gramos ? ` · ${String(o.peso_gramos).replace(".", ",")} g` : ""}
            {o.fecha_promesa ? ` · entrega ${formatoFecha(o.fecha_promesa)}` : ""}
          </span>
          <span className="text-xs text-inv-muted">Cliente: <Link href={`/clientes/${cli.id}`} className="text-inv-text">{cli.nombre}</Link>{o.tecnico ? ` · Joyero: ${o.tecnico}` : ""}</span>
          <div className="flex flex-wrap gap-2">
            {cli.telefono && cli.acepta_mensajes && abierta && (
              <a href={enlaceWhatsApp(cli.telefono, mensaje)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-full bg-teal px-4 text-sm text-white no-underline">
                {o.estado === "lista" ? "Avisar que está lista" : "Escribir por WhatsApp"}
              </a>
            )}
            <Link href={`/recibo/taller/${o.id}`} target="_blank" className="inline-flex h-10 items-center rounded-full border border-white/30 px-4 text-sm text-inv-text no-underline">Imprimir comprobante</Link>
          </div>
        </section>

        <Tarjeta delay={0.08} className="flex-[1_1_320px]">
          {abierta ? (
            <>
              {sig && (
                <>
                  <TituloTarjeta titulo="Siguiente paso" sub={sig.estado === "entregada" && saldo > 0 ? `Primero cobra el saldo de ${formatoCOP(saldo)}` : undefined} />
                  <FormAccion accion={avanzarOrden} boton={sig.texto} deshabilitado={!s.puedeEscribir || (sig.estado === "entregada" && saldo > 0)}>
                    <input type="hidden" name="orden_id" value={o.id} />
                    <input type="hidden" name="estado" value={sig.estado} />
                  </FormAccion>
                </>
              )}
              {saldo > 0 && (
                <>
                  <TituloTarjeta titulo="Cobrar" sub="Entra a la caja abierta de tu sede" />
                  <FormAccion accion={cobrarOrden} boton="Registrar pago" deshabilitado={!s.puedeEscribir}>
                    <input type="hidden" name="orden_id" value={o.id} />
                    <div className="grid grid-cols-2 gap-3">
                      <Selector etiqueta="Medio de pago" name="metodo" defaultValue="efectivo">
                        {Object.entries(METODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </Selector>
                      <Campo etiqueta="Monto" name="monto" type="number" min="1" max={saldo} required defaultValue={saldo} />
                      <Campo etiqueta="Recibido (efectivo)" name="recibido" type="number" min="0" />
                      <Campo etiqueta="Referencia" name="referencia" />
                    </div>
                  </FormAccion>
                </>
              )}
            </>
          ) : (
            <TituloTarjeta titulo={o.estado === "entregada" ? `Entregada el ${formatoFecha(o.entregada_at!)}` : "Orden cancelada"} sub={o.cancelada_motivo ?? undefined} />
          )}
        </Tarjeta>
      </div>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        <Tarjeta delay={0.14}>
          <TituloTarjeta titulo="Pagos" sub={`${pagos.length} pagos`} />
          {pagos.map((p) => (
            <div key={p.id} className="flex justify-between border-t border-line py-2.5 text-sm"><span className="flex flex-col"><span>{METODOS[p.metodo]}</span><span className="text-xs text-muted">{formatoFecha(p.created_at)}</span></span><Pildora tono="ok">{formatoCOP(p.monto)}</Pildora></div>
          ))}
          {pagos.length === 0 && <p className="m-0 text-sm text-muted">Sin pagos todavía.</p>}
        </Tarjeta>
        {abierta && (
          <Tarjeta delay={0.2}>
            <TituloTarjeta titulo="Editar orden" sub={o.costo ? `Margen: ${formatoCOP(o.precio - o.costo)}` : "El costo del joyero es interno"} />
            <FormAccion accion={actualizarOrden} boton="Guardar cambios" deshabilitado={!s.puedeEscribir}>
              <input type="hidden" name="orden_id" value={o.id} />
              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="Valor para el cliente" name="precio" type="number" min={pagado} defaultValue={o.precio} />
                <Campo etiqueta="Costo del joyero" name="costo" type="number" min="0" defaultValue={o.costo} />
                <Campo etiqueta="Joyero" name="tecnico" defaultValue={o.tecnico ?? ""} />
                <Campo etiqueta="Fecha de entrega" name="fecha_promesa" type="date" defaultValue={o.fecha_promesa ?? ""} />
                <Campo etiqueta="Notas" name="notas" defaultValue={o.notas ?? ""} className="col-span-2" />
              </div>
            </FormAccion>
          </Tarjeta>
        )}
      </div>

      {esAdmin && abierta && (
        <Tarjeta delay={0.26}>
          <TituloTarjeta titulo="Cancelar orden" sub="Los pagos quedan registrados para devolución o saldo a favor." />
          <FormAccion accion={avanzarOrden} boton="Cancelar orden" variante="peligro" deshabilitado={!s.puedeEscribir}>
            <input type="hidden" name="orden_id" value={o.id} />
            <input type="hidden" name="estado" value="cancelada" />
            <Campo etiqueta="Motivo" name="motivo" required placeholder="El cliente desistió, no tiene arreglo…" />
          </FormAccion>
        </Tarjeta>
      )}
    </div>
  );
}
