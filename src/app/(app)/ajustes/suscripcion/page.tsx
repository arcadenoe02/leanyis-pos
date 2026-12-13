import type { Metadata } from "next";
import { Mensaje, Pildora, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { ESTADO_TEXTO } from "@/lib/estado";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { FormAccion } from "@/components/form-accion";
import { TarjetasPlanes } from "@/components/plan/tarjetas-planes";
import { cancelarCambioPlan } from "@/lib/acciones/suscripcion";
import { CAMPOS_PLAN, type OpcionPlan, type Plan } from "@/lib/planes";
import { PagoConLlave, type DatosLlave, type OpcionPago } from "@/components/plan/pago-llave";
import { wompiPlataformaActivo } from "@/lib/wompi";

export const metadata: Metadata = { title: "Mensualidad" };

const ETAPAS = [
  { t: "5 días antes", d: "Aviso a la superadministradora en el sistema (y por correo y WhatsApp en la fase 5)." },
  { t: "Día del vencimiento", d: "Aviso de vencimiento. Todo sigue funcionando." },
  { t: "Días 1 a 7", d: "Periodo de gracia con aviso visible. Todo sigue funcionando." },
  { t: "Día 8", d: "Solo lectura: se consulta y se exporta, pero no se registran ventas ni cambios." },
  { t: "Al pagar", d: "Se reactiva al instante, sin perder información." },
];

export default async function Suscripcion({ searchParams }: PageProps<"/ajustes/suscripcion">) {
  const { pago, plan: avisoPlan } = await searchParams;
  const s = await exigirSesion();
  const supabase = await crearClienteServidor();
  const [{ data: pagos }, { data: plan }, { data: precio }, { data: planes }, { data: opciones }, { data: cambios }, { data: cobro }, { data: reportes }] = await Promise.all([
    supabase.from("pagos_suscripcion").select("id, monto, periodo_desde, periodo_hasta, proveedor, estado, created_at").eq("empresa_id", s.empresa.id).order("created_at", { ascending: false }).limit(24),
    s.suscripcion ? supabase.from("planes").select("max_sedes, max_usuarios").eq("id", s.suscripcion.plan_id).single() : Promise.resolve({ data: null }),
    supabase.rpc("precio_de_suscripcion", { p_empresa: s.empresa.id }).maybeSingle<{ mensual: number; anual: number | null }>(),
    supabase.from("planes").select(CAMPOS_PLAN).order("orden"),
    supabase.rpc("opciones_de_plan"),
    supabase.from("cambios_plan").select("id, plan_anterior, plan_nuevo, tipo, monto, efectivo_desde, created_at").order("created_at", { ascending: false }).limit(12),
    supabase.from("config_plataforma").select("llave_breb, titular, instrucciones").eq("id", 1).maybeSingle<DatosLlave>(),
    supabase.from("reportes_pago").select("id, tipo, meses, monto, referencia, estado, nota, created_at").eq("empresa_id", s.empresa.id).order("created_at", { ascending: false }).limit(12),
  ]);
  const conWompi = wompiPlataformaActivo();
  const ESTADO_REPORTE: Record<string, { t: string; tono: "ok" | "warn" | "bad" }> = {
    en_revision: { t: "en revisión", tono: "warn" }, aprobado: { t: "aprobado", tono: "ok" }, rechazado: { t: "rechazado", tono: "bad" },
  };
  const listaOpciones = (opciones ?? []) as OpcionPlan[];
  const listaPlanes = ((planes ?? []) as Plan[]).filter((p) => listaOpciones.some((o) => o.plan_id === p.id));
  const nombreDe = (id: string) => listaPlanes.find((p) => p.id === id)?.nombre ?? id;
  const TIPO_CAMBIO: Record<string, string> = { subida: "Subió", bajada: "Programó bajar", bajada_cancelada: "Canceló bajar", bajada_aplicada: "Bajó" };
  const sus = s.suscripcion;
  const esDueña = s.perfil.rol === "superadmin";

  return (
    <div className="flex flex-col gap-4">
      {pago === "sin-configurar" && <Mensaje tono="warn">El pago en línea aún no está configurado. Escríbenos para activarlo.</Mensaje>}
      {pago === "retorno" && <Mensaje tono="ok">Recibimos tu pago. Si fue aprobado, el sistema se actualiza en unos segundos.</Mensaje>}
      {pago === "plan" && <Mensaje tono="ok">Recibimos el pago de la diferencia. Si fue aprobado, tu nuevo plan se activa en unos segundos.</Mensaje>}
      {avisoPlan === "cambiado" && <Mensaje tono="ok">Listo: tu plan ya cambió.</Mensaje>}
      {avisoPlan === "programado" && <Mensaje tono="ok">Listo: el cambio de plan quedó programado para tu próxima renovación.</Mensaje>}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        {sus && (
          <section className="inv animate-bi flex flex-col gap-3 rounded-3xl p-5" style={{ animationDelay: ".1s" }}>
            <div className="flex items-start justify-between">
              <span className="flex flex-col gap-0.5">
                <span className="text-base font-medium">Plan {sus.plan_nombre}</span>
                <span className="text-xs text-inv-muted">{plan ? `Hasta ${plan.max_sedes} sedes · ${plan.max_usuarios} usuarios` : ""}</span>
              </span>
              <span className="inline-flex h-6 items-center rounded-full bg-white/15 px-2.5 text-xs font-medium text-inv-text dark:bg-black/10">{ESTADO_TEXTO[sus.estado].texto}</span>
            </div>
            <span className="text-[34px] font-light tracking-[-0.02em]">{formatoCOP(sus.precio_mensual)}<span className="text-sm text-inv-muted"> / mes</span></span>
            <span className="text-sm text-inv-muted">
              {sus.es_demo
                ? "Cuenta demo · sin vencimiento"
                : sus.dias_restantes > 365
                  ? `Pagada por adelantado hasta el ${formatoFecha(sus.pagado_hasta)}`
                  : `Pagada hasta el ${formatoFecha(sus.pagado_hasta)}${sus.dias_restantes >= 0 ? ` · faltan ${sus.dias_restantes} días` : ` · venció hace ${-sus.dias_restantes} días`}`}
            </span>
            {sus.plan_siguiente && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/10 px-3 py-2 text-sm dark:bg-black/5">
                <span>Desde tu próxima renovación pasas al plan <strong className="font-medium">{sus.plan_siguiente_nombre}</strong>.</span>
                {esDueña && (
                  <FormAccion accion={cancelarCambioPlan} boton="Seguir en mi plan" className="!gap-2">
                    <></>
                  </FormAccion>
                )}
              </div>
            )}
            {esDueña && conWompi && !sus.es_demo && (
              <div className="mt-1 flex flex-wrap gap-2">
                <a href="/api/suscripcion/pagar?ciclo=mensual" className="inline-flex h-[42px] items-center rounded-full bg-teal px-[18px] text-sm font-medium text-white no-underline">
                  Pagar 1 mes
                </a>
                {precio?.anual ? (
                  <a href="/api/suscripcion/pagar?ciclo=anual" className="inline-flex h-[42px] items-center rounded-full border border-white/30 px-[18px] text-sm text-inv-text no-underline">
                    Pagar 1 año · {formatoCOP(precio.anual)}
                  </a>
                ) : null}
              </div>
            )}
            <span className="text-xs text-inv-muted">{conWompi ? "Tarjeta, PSE, Nequi, Bancolombia y más, con Wompi." : "Pago con llave Bre-B desde la app de tu banco."}</span>
          </section>
        )}
        <Tarjeta delay={0.16}>
          <TituloTarjeta titulo="Si la mensualidad se atrasa" sub="Bloqueo escalonado, nunca de golpe" />
          {ETAPAS.map((e) => (
            <div key={e.t} className="flex gap-3 border-t border-line py-2">
              <span className="w-32 flex-none text-sm font-medium">{e.t}</span>
              <span className="text-sm text-muted">{e.d}</span>
            </div>
          ))}
        </Tarjeta>
      </div>

      {sus && esDueña && !conWompi && !sus.es_demo && (
        <Tarjeta delay={0.13}>
          <TituloTarjeta titulo="Pagar con llave" sub="Transfiere desde tu banco y cuéntanos. Lo aprobamos y tu mensualidad queda al día." />
          <PagoConLlave
            datos={cobro ?? null}
            enRevision={(reportes ?? []).filter((r) => r.estado === "en_revision").length}
            opciones={[
              { valor: "mensualidad:1:", etiqueta: "1 mes", monto: precio?.mensual ?? sus.precio_mensual },
              ...(precio?.anual ? [{ valor: "mensualidad:12:", etiqueta: "1 año", monto: precio.anual }] : []),
            ] satisfies OpcionPago[]}
          />
        </Tarjeta>
      )}

      {sus && listaPlanes.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <span className="flex flex-col gap-0.5">
              <span className="text-base font-medium">Planes</span>
              <span className="text-xs text-muted">
                Si subes, el cambio es inmediato y solo pagas la diferencia por los días que quedan. Si bajas, empieza en tu próxima renovación, sin cobros extra.
              </span>
            </span>
            {!esDueña && <span className="text-xs text-muted">Solo el superadministrador puede cambiar el plan.</span>}
          </div>
          <TarjetasPlanes planes={listaPlanes} opciones={listaOpciones} esDueña={esDueña} planSiguiente={sus.plan_siguiente} pagadoHasta={sus.pagado_hasta} />
        </section>
      )}

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        <Tarjeta delay={0.22}>
          <TituloTarjeta titulo="Pagos" sub="Historial de mensualidades" />
          {(pagos ?? []).length === 0 && <span className="text-sm text-muted">Aún no hay pagos registrados.</span>}
          {(pagos ?? []).map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
              <span className="flex flex-col">
                <span className="font-medium">{formatoCOP(p.monto)}</span>
                <span className="text-xs text-muted">{formatoFecha(p.periodo_desde)} al {formatoFecha(p.periodo_hasta)} · {p.proveedor}</span>
              </span>
              <Pildora tono={p.estado === "aprobado" ? "ok" : "warn"}>{p.estado}</Pildora>
            </div>
          ))}
          {(reportes ?? []).length > 0 && (
            <>
              <span className="mt-2 text-sm font-medium">Pagos con llave reportados</span>
              {(reportes ?? []).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 text-sm">
                  <span className="flex flex-col">
                    <span className="font-medium">{formatoCOP(r.monto)} · {r.tipo === "subida" ? "cambio de plan" : r.meses === 12 ? "1 año" : "1 mes"}</span>
                    <span className="text-xs text-muted">{formatoFecha(r.created_at.slice(0, 10))}{r.referencia ? ` · ref. ${r.referencia}` : ""}{r.estado === "rechazado" && r.nota ? ` · ${r.nota}` : ""}</span>
                  </span>
                  <Pildora tono={ESTADO_REPORTE[r.estado]?.tono ?? "warn"}>{ESTADO_REPORTE[r.estado]?.t ?? r.estado}</Pildora>
                </div>
              ))}
            </>
          )}
          {(cambios ?? []).length > 0 && (
            <>
              <span className="mt-2 text-sm font-medium">Cambios de plan</span>
              {(cambios ?? []).map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 text-sm">
                  <span className="flex flex-col">
                    <span>{TIPO_CAMBIO[c.tipo] ?? c.tipo}: {nombreDe(c.plan_anterior)} → {nombreDe(c.plan_nuevo)}</span>
                    <span className="text-xs text-muted">{formatoFecha(c.created_at.slice(0, 10))}{c.tipo === "bajada" ? ` · desde el ${formatoFecha(c.efectivo_desde)}` : ""}</span>
                  </span>
                  {c.monto > 0 && <span className="font-medium">{formatoCOP(c.monto)}</span>}
                </div>
              ))}
            </>
          )}
        </Tarjeta>
        <Tarjeta delay={0.28}>
          <TituloTarjeta titulo="Tu información es tuya" sub="Siempre puedes descargarla, incluso en solo lectura" />
          <p className="m-0 text-sm text-muted">
            Descarga una copia completa de los datos de {s.empresa.nombre} en formato JSON. Nunca borramos información por falta de pago.
          </p>
          <a href="/api/exportar" className="inline-flex h-[42px] items-center self-start rounded-full border border-ghost-border bg-ghost px-[18px] text-sm text-text no-underline hover:bg-chip">
            Descargar copia de mis datos
          </a>
        </Tarjeta>
      </div>
    </div>
  );
}
