import type { Metadata } from "next";
import Link from "next/link";
import { FormAccion } from "@/components/form-accion";
import { SelectorSede } from "@/components/selector-sede";
import { Campo, Intro, Mensaje, Pildora, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { abrirCaja, anularVenta, cerrarCaja, emitirDocumento } from "@/lib/acciones/ventas";
import { ESTADO_VENTA, METODOS, fechaEnDias, horaCorta, type Metodo } from "@/lib/formato";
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
  const [{ data: dian }, { data: docs }, { data: recientes }] = await Promise.all([
    supabase.from("config_dian").select("activo, ambiente, prefijo, siguiente_numero, numero_hasta, vigente_hasta").eq("empresa_id", s.empresa.id).maybeSingle(),
    supabase.from("documentos_dian").select("id, venta_id, prefijo, numero, estado, cufe, mensaje, created_at, ventas(numero, total)").order("created_at", { ascending: false }).limit(30),
    supabase.from("ventas").select("id, numero, total, created_at, documentos_dian(id)").in("estado", ["pagada", "separe_completado"]).gte("created_at", fechaEnDias(-30)).order("created_at", { ascending: false }).limit(200),
  ]);
  const sinDocumento = ((recientes ?? []) as unknown as { id: string; numero: string; total: number; created_at: string; documentos_dian: unknown }[])
    .filter((v) => !v.documentos_dian || (Array.isArray(v.documentos_dian) && v.documentos_dian.length === 0)).slice(0, 15);
  const puedeEmitir = ["superadmin", "admin", "contador"].includes(s.perfil.rol);
  const TONO_DOC: Record<string, "ok" | "warn" | "bad" | "neutro"> = { aceptado: "ok", validando: "warn", pendiente: "warn", rechazado: "bad", error: "bad" };
  const TEXTO_DOC: Record<string, string> = { aceptado: "Aceptado DIAN", validando: "Validando", pendiente: "Pendiente", rechazado: "Rechazado", error: "Error de envío" };

  return (
    <div className="flex flex-col gap-5">
      <Intro acciones={<SelectorSede actual={actual.id} opciones={opciones} fija={fija} />}>
        Apertura, cierre y cuadre de caja por medio de pago. Documentos electrónicos DIAN de cada venta.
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

      <Tarjeta delay={0.28}>
        <TituloTarjeta titulo="Facturación electrónica DIAN" sub={dian?.activo
          ? `Documento equivalente POS · ${dian.ambiente === "produccion" ? "producción" : "modo de pruebas"} · siguiente ${dian.prefijo ?? ""}${dian.siguiente_numero ?? "—"}${dian.numero_hasta ? ` de ${dian.numero_hasta}` : ""}${dian.vigente_hasta ? ` · resolución vence ${formatoFecha(dian.vigente_hasta)}` : ""}`
          : "Aún no está activa. La activa el administrador de la plataforma con la resolución DIAN."}>
          <Pildora tono={dian?.activo ? (dian.ambiente === "produccion" ? "ok" : "warn") : "neutro"}>{dian?.activo ? (dian.ambiente === "produccion" ? "Activa" : "Pruebas") : "Inactiva"}</Pildora>
        </TituloTarjeta>
        {dian?.activo && puedeEmitir && sinDocumento.length > 0 && (
          <div className="flex flex-col gap-2 rounded-2xl bg-warn-bg/60 p-3">
            <span className="text-xs text-warn-fg">Ventas pagadas sin documento electrónico (últimos 30 días)</span>
            {sinDocumento.map((v) => (
              <div key={v.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{v.numero} · {formatoFecha(v.created_at)} · {formatoCOP(v.total)}</span>
                <FormAccion accion={emitirDocumento} boton="Emitir"><input type="hidden" name="venta_id" value={v.id} /></FormAccion>
              </div>
            ))}
          </div>
        )}
        {(docs ?? []).map((d) => {
          const venta = d.ventas as unknown as { numero: string; total: number } | null;
          return (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-2.5 text-sm">
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{d.prefijo ?? ""}{d.numero} · {venta?.numero} · {formatoCOP(venta?.total ?? 0)}</span>
                <span className="truncate text-xs text-muted">{d.cufe ? `CUDE ${d.cufe.slice(0, 18)}…` : d.mensaje ?? ""}</span>
              </span>
              <span className="flex items-center gap-2">
                <Pildora tono={TONO_DOC[d.estado]}>{TEXTO_DOC[d.estado] ?? d.estado}</Pildora>
                {puedeEmitir && ["error", "validando", "pendiente"].includes(d.estado) && (
                  <FormAccion accion={emitirDocumento} boton="Reintentar"><input type="hidden" name="venta_id" value={d.venta_id} /></FormAccion>
                )}
              </span>
            </div>
          );
        })}
        {dian?.activo && (docs ?? []).length === 0 && <span className="text-sm text-muted">Aún no hay documentos emitidos.</span>}
      </Tarjeta>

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
