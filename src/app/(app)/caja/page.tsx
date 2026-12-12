import type { Metadata } from "next";
import Link from "next/link";
import { FormAccion } from "@/components/form-accion";
import { SelectorSede } from "@/components/selector-sede";
import { Campo, Intro, Mensaje, Pildora, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { abrirCaja, anularVenta, cerrarCaja } from "@/lib/acciones/ventas";
import { ESTADO_VENTA, METODOS, horaCorta, type Metodo } from "@/lib/formato";
import { sedeActiva } from "@/lib/sede-activa";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Caja" };

type Venta = { id: string; numero: string; tipo: string; estado: string; total: number; created_at: string; clientes: { nombre: string } | null };

export default async function Caja({ searchParams }: PageProps<"/caja">) {
  const s = await exigirModulo("caja");
  const { cierre } = (await searchParams) as Record<string, string>;
  const dif = cierre !== undefined ? Number(cierre) : null;
  const { actual, opciones, fija } = await sedeActiva(s);
  if (!actual) return <Mensaje tono="warn">No hay sedes activas.</Mensaje>;
  const supabase = await crearClienteServidor();
  const { data: caja } = await supabase.from("cajas").select("id, base, abierta_at").eq("sede_id", actual.id).is("cerrada_at", null).maybeSingle();
  const [{ data: pagos }, { data: ventas }, { data: historial }, { data: esperado }] = await Promise.all([
    caja ? supabase.from("pagos").select("metodo, monto, es_abono, anulado").eq("caja_id", caja.id) : Promise.resolve({ data: [] }),
    caja ? supabase.from("ventas").select("id, numero, tipo, estado, total, created_at, clientes(nombre)").eq("caja_id", caja.id).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    supabase.from("cajas").select("id, base, abierta_at, cerrada_at, efectivo_esperado, efectivo_contado").eq("sede_id", actual.id).not("cerrada_at", "is", null).order("cerrada_at", { ascending: false }).limit(10),
    caja ? supabase.rpc("efectivo_esperado", { p_caja: caja.id }) : Promise.resolve({ data: null }),
  ]);
  const validos = ((pagos ?? []) as { metodo: Metodo; monto: number; es_abono: boolean; anulado: boolean }[]).filter((p) => !p.anulado);
  const porMetodo = Object.entries(validos.reduce<Record<string, number>>((a, p) => ({ ...a, [p.metodo]: (a[p.metodo] ?? 0) + p.monto }), {}))
    .sort((a, b) => b[1] - a[1]);
  const totalIngresos = validos.reduce((a, p) => a + p.monto, 0);
  const abonos = validos.filter((p) => p.es_abono).reduce((a, p) => a + p.monto, 0);
  const puedeAnular = ["superadmin", "admin"].includes(s.perfil.rol);
  const puedeOperar = s.perfil.rol !== "contador";

  return (
    <div className="flex flex-col gap-5">
      <Intro acciones={<SelectorSede actual={actual.id} opciones={opciones} fija={fija} />}>
        Apertura, cierre y cuadre de caja por medio de pago. La facturación electrónica DIAN llega en la fase 4.
      </Intro>

      {dif !== null && !Number.isNaN(dif) && (
        <Mensaje tono={dif === 0 ? "ok" : dif > 0 ? "warn" : "bad"}>
          {dif === 0 ? "Caja cerrada y cuadrada." : dif > 0 ? `Caja cerrada. Sobran ${formatoCOP(dif)}.` : `Caja cerrada. Faltan ${formatoCOP(-dif)}.`}
        </Mensaje>
      )}
      {!caja ? (
        <Tarjeta className="mx-auto w-full max-w-md">
          <TituloTarjeta titulo={`Caja cerrada · ${actual.nombre}`} sub="Ábrela con la base en efectivo para empezar a vender" />
          {puedeOperar ? (
            <FormAccion accion={abrirCaja} boton="Abrir caja" deshabilitado={!s.puedeEscribir}>
              <input type="hidden" name="sede_id" value={actual.id} />
              <Campo etiqueta="Base en efectivo" name="base" type="number" min="0" defaultValue="300000" />
            </FormAccion>
          ) : <p className="m-0 text-sm text-muted">El contador solo consulta.</p>}
        </Tarjeta>
      ) : (
        <>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            <section className="inv animate-bi flex flex-col gap-1 rounded-3xl p-5"><span className="text-xs text-inv-muted">Ingresos de esta caja</span><span className="texto-oro text-[28px] font-light">{formatoCOP(totalIngresos)}</span><span className="text-xs text-inv-muted">{(ventas ?? []).length} documentos · abierta {horaCorta(caja.abierta_at)}</span></section>
            <Tarjeta delay={0.06} className="gap-1"><span className="text-xs text-muted">Efectivo esperado</span><span className="text-[28px] font-light">{formatoCOP(esperado ?? 0)}</span><span className="text-xs text-muted">Base {formatoCOP(caja.base)} + efectivo recibido</span></Tarjeta>
            <Tarjeta delay={0.12} className="gap-1"><span className="text-xs text-muted">Abonos de separe</span><span className="text-[28px] font-light">{formatoCOP(abonos)}</span></Tarjeta>
          </div>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
            <Tarjeta delay={0.16}>
              <TituloTarjeta titulo="Por medio de pago" sub="Para cuadrar datáfono, Nequi y bancos" />
              {porMetodo.length === 0 && <span className="text-sm text-muted">Aún no hay pagos.</span>}
              {porMetodo.map(([m, v]) => <div key={m} className="flex justify-between border-t border-line py-2.5"><span>{METODOS[m as Metodo]}</span><span className="font-medium">{formatoCOP(v)}</span></div>)}
            </Tarjeta>
            {puedeOperar && (
              <Tarjeta delay={0.2}>
                <TituloTarjeta titulo="Cerrar caja" sub="Cuenta el efectivo y escribe el total" />
                <FormAccion accion={cerrarCaja} boton="Cerrar caja">
                  <input type="hidden" name="caja_id" value={caja.id} />
                  <Campo etiqueta="Efectivo contado" name="contado" type="number" min="0" required />
                  <Campo etiqueta="Notas" name="notas" placeholder="Opcional" />
                </FormAccion>
              </Tarjeta>
            )}
          </div>
          <Tarjeta delay={0.24}>
            <TituloTarjeta titulo="Movimientos de la caja" />
            {(ventas as Venta[] | null ?? []).map((v) => (
              <details key={v.id} className="border-t border-line py-2.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm">
                  <span className="flex flex-col"><span className="font-medium">{v.numero} · {v.clientes?.nombre ?? "Consumidor final"}</span><span className="text-xs text-muted">{horaCorta(v.created_at)} · {v.tipo === "separe" ? "Plan separe" : "Contado"}</span></span>
                  <span className="flex items-center gap-3"><Pildora tono={ESTADO_VENTA[v.estado]?.tono}>{ESTADO_VENTA[v.estado]?.texto}</Pildora><span className="font-medium">{formatoCOP(v.total)}</span></span>
                </summary>
                <div className="flex flex-wrap items-end gap-3 pt-3">
                  <Link href={v.tipo === "separe" ? `/separe/${v.id}` : `/recibo/${v.id}`} target={v.tipo === "separe" ? undefined : "_blank"} className="text-sm">Ver {v.tipo === "separe" ? "separe" : "comprobante"}</Link>
                  {puedeAnular && v.tipo === "contado" && v.estado === "pagada" && (
                    <FormAccion accion={anularVenta} boton="Anular venta" deshabilitado={!s.puedeEscribir} className="flex-1">
                      <input type="hidden" name="venta_id" value={v.id} />
                      <Campo etiqueta="Motivo de la anulación" name="motivo" required />
                    </FormAccion>
                  )}
                </div>
              </details>
            ))}
            {(ventas ?? []).length === 0 && <span className="text-sm text-muted">Sin ventas todavía.</span>}
          </Tarjeta>
        </>
      )}

      <Tarjeta delay={0.3}>
        <TituloTarjeta titulo="Cierres anteriores" sub={actual.nombre} />
        {(historial ?? []).length === 0 && <span className="text-sm text-muted">Aún no hay cierres.</span>}
        {(historial ?? []).map((c) => {
          const dif = (c.efectivo_contado ?? 0) - (c.efectivo_esperado ?? 0);
          return (
            <div key={c.id} className="flex items-center justify-between border-t border-line py-2.5 text-sm">
              <span className="flex flex-col"><span className="font-medium">{formatoFecha(c.cerrada_at!)}</span><span className="text-xs text-muted">{horaCorta(c.abierta_at)} a {horaCorta(c.cerrada_at!)} · esperado {formatoCOP(c.efectivo_esperado ?? 0)}</span></span>
              <Pildora tono={dif === 0 ? "ok" : dif > 0 ? "warn" : "bad"}>{dif === 0 ? "Cuadrada" : dif > 0 ? `Sobran ${formatoCOP(dif)}` : `Faltan ${formatoCOP(-dif)}`}</Pildora>
            </div>
          );
        })}
      </Tarjeta>
    </div>
  );
}
