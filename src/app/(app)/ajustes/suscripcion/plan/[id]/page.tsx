import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Mensaje, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { cambiarPlan } from "@/lib/acciones/suscripcion";
import { CAMPOS_PLAN, type OpcionPlan, type Plan } from "@/lib/planes";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { PagoConLlave, type DatosLlave } from "@/components/plan/pago-llave";
import { wompiPlataformaActivo } from "@/lib/wompi";

export const metadata: Metadata = { title: "Cambiar de plan" };

function Fila({ etiqueta, antes, despues }: { etiqueta: string; antes: string; despues: string }) {
  const cambia = antes !== despues;
  return (
    <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3 border-t border-line py-2.5 text-sm">
      <span className="text-muted">{etiqueta}</span>
      <span className={cambia ? "text-muted line-through decoration-1" : ""}>{antes}</span>
      <span className="text-muted" aria-hidden>→</span>
      <span className={cambia ? "font-medium" : ""}>{despues}</span>
    </div>
  );
}

export default async function CambiarPlan({ params }: PageProps<"/ajustes/suscripcion/plan/[id]">) {
  const { id } = await params;
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin" || !s.suscripcion) redirect("/ajustes/suscripcion");
  const sus = s.suscripcion;
  const supabase = await crearClienteServidor();
  const [{ data: planes }, { data: opciones }, { data: cobro }] = await Promise.all([
    supabase.from("planes").select(CAMPOS_PLAN).in("id", [id, sus.plan_id]),
    supabase.rpc("opciones_de_plan"),
    supabase.from("config_plataforma").select("llave_breb, titular, instrucciones").eq("id", 1).maybeSingle<DatosLlave>(),
  ]);
  const conWompi = wompiPlataformaActivo();
  const nuevo = (planes as Plan[] | null)?.find((p) => p.id === id);
  const actual = (planes as Plan[] | null)?.find((p) => p.id === sus.plan_id);
  const op = ((opciones ?? []) as OpcionPlan[]).find((o) => o.plan_id === id);
  if (!nuevo || !actual || !op) notFound();
  if (op.tipo === "actual") redirect("/ajustes/suscripcion");

  const sube = op.tipo === "subida";
  const diferencia = op.precio_nuevo - op.precio_actual;
  const pierdeTienda = actual.tienda_en_linea && !nuevo.tienda_en_linea;
  const ganadas = nuevo.caracteristicas.filter((c) => !actual.caracteristicas.includes(c));

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4">
      <Link href="/ajustes/suscripcion" className="text-sm text-muted no-underline hover:text-text">← Volver a Mensualidad</Link>
      <Tarjeta>
        <TituloTarjeta
          titulo={sube ? `Subir al plan ${nuevo.nombre}` : `Cambiar al plan ${nuevo.nombre}`}
          sub={sube ? "El cambio es inmediato." : op.inmediato ? "El cambio es inmediato." : `Sigues en ${actual.nombre} hasta el ${formatoFecha(sus.pagado_hasta)}.`}
        />
        <div>
          <Fila etiqueta="Plan" antes={actual.nombre} despues={nuevo.nombre} />
          <Fila etiqueta="Valor mensual" antes={formatoCOP(op.precio_actual)} despues={formatoCOP(op.precio_nuevo)} />
          <Fila etiqueta="Sedes" antes={String(actual.max_sedes)} despues={String(nuevo.max_sedes)} />
          <Fila etiqueta="Usuarios" antes={String(actual.max_usuarios)} despues={String(nuevo.max_usuarios)} />
          <Fila etiqueta="Tienda en línea" antes={actual.tienda_en_linea ? "Sí" : "No"} despues={nuevo.tienda_en_linea ? "Sí" : "No"} />
        </div>
        {sube && ganadas.length > 0 && (
          <p className="m-0 text-sm text-muted">Ganas: {ganadas.join(", ")}.</p>
        )}
        {op.precio_actual !== actual.precio_mensual && (
          <Mensaje tono="warn">Tu precio especial de {formatoCOP(op.precio_actual)} aplica solo al plan {actual.nombre}. En el plan {nuevo.nombre} pagas el valor normal.</Mensaje>
        )}
        {pierdeTienda && <Mensaje tono="warn">El plan {nuevo.nombre} no incluye tienda en línea: la tienda deja de estar disponible cuando empiece el cambio.</Mensaje>}
        {op.motivo && <Mensaje tono="bad">{op.motivo}</Mensaje>}
      </Tarjeta>

      {!op.motivo && (
        <section className="inv animate-bi flex flex-col gap-3 rounded-3xl p-5" style={{ animationDelay: ".1s" }}>
          {sube ? (
            op.monto > 0 ? (
              <>
                <span className="text-sm text-inv-muted">Cuánto pagas hoy</span>
                <span className="text-[34px] font-light tracking-[-0.02em]">{formatoCOP(op.monto)}</span>
                <span className="text-sm text-inv-muted">
                  Diferencia de {formatoCOP(diferencia)} al mes ÷ 30 días × {op.dias_restantes} {op.dias_restantes === 1 ? "día" : "días"} que quedan de tu periodo pagado (hasta el {formatoFecha(sus.pagado_hasta)}).
                  Desde tu renovación pagas {formatoCOP(op.precio_nuevo)} al mes.
                </span>
                {conWompi ? (
                  <>
                    <a href={`/api/suscripcion/subir?plan=${nuevo.id}`} className="inline-flex h-[42px] items-center self-start rounded-full bg-teal px-[18px] text-sm font-medium text-white no-underline">
                      Pagar {formatoCOP(op.monto)} y subir
                    </a>
                    <span className="text-xs text-inv-muted">Tarjeta, PSE, Nequi, Bancolombia y más, con Wompi. El plan cambia apenas se apruebe el pago.</span>
                  </>
                ) : (
                  <span className="text-xs text-inv-muted">Paga con llave Bre-B aquí abajo. El plan cambia apenas aprobemos tu pago.</span>
                )}
              </>
            ) : (
              <>
                <span className="text-sm text-inv-muted">
                  {sus.es_demo ? "En la demo el cambio no tiene costo." : "No hay días pagados por cobrar: el cambio no tiene costo hoy."} Desde tu próximo pago, el valor es {formatoCOP(op.precio_nuevo)} al mes.
                </span>
                <FormAccion accion={cambiarPlan} boton={`Subir a ${nuevo.nombre}`} className="!gap-2 [&>div]:justify-start">
                  <input type="hidden" name="plan" value={nuevo.id} />
                </FormAccion>
              </>
            )
          ) : (
            <>
              <span className="text-sm text-inv-muted">
                {op.inmediato
                  ? `El cambio es inmediato y desde tu próximo pago el valor es ${formatoCOP(op.precio_nuevo)} al mes.`
                  : `Sin prorrateo ni cobros extra: aprovechas lo que ya pagaste hasta el ${formatoFecha(sus.pagado_hasta)}. Desde el ${formatoFecha(op.efectivo_desde)} pasas al plan ${nuevo.nombre} y pagas ${formatoCOP(op.precio_nuevo)} al mes. Puedes deshacerlo antes de esa fecha.`}
              </span>
              <FormAccion accion={cambiarPlan} boton={op.inmediato ? `Cambiar a ${nuevo.nombre}` : "Programar el cambio"} className="!gap-2 [&>div]:justify-start">
                <input type="hidden" name="plan" value={nuevo.id} />
              </FormAccion>
            </>
          )}
        </section>
      )}

      {!op.motivo && sube && op.monto > 0 && !conWompi && (
        <Tarjeta delay={0.16}>
          <TituloTarjeta titulo="Pagar con llave" sub="Transfiere desde tu banco y cuéntanos." />
          <PagoConLlave datos={cobro ?? null} enRevision={0} opciones={[{ valor: `subida:1:${nuevo.id}`, etiqueta: `Subir a ${nuevo.nombre}`, monto: op.monto }]} />
        </Tarjeta>
      )}
    </div>
  );
}
