import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Encabezado } from "@/components/encabezado";
import { FormAccion } from "@/components/form-accion";
import { Lampara } from "@/components/lampara-tema";
import { Campo, Pildora, Selector, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { cerrarSesion } from "@/lib/acciones/auth";
import { actualizarAccesoCliente, ajustarSuscripcion, cambiarPlanCliente, crearEmpresa, aprobarReportePago, guardarCobroLlave, guardarConfigDian, guardarPlan, rechazarReportePago, registrarPagoManual } from "@/lib/acciones/plataforma";
import { ESTADO_TEXTO } from "@/lib/estado";
import type { EstadoSuscripcion } from "@/lib/permisos";
import { esPlataformaAdmin } from "@/lib/sesion";
import { enlaceWhatsApp } from "@/lib/formato";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearInvitacionDemo, revocarInvitacionDemo } from "@/lib/acciones/demo-invitados";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Plataforma" };

type Fila = {
  id: string; nombre: string; slug: string; whatsapp: string | null; telefono: string | null;
  suscripciones: { plan_id: string; pagado_hasta: string; suspendida: boolean; nota_interna: string | null; precio_mensual_personalizado: number | null } | null;
};

const haceDias = (n: number) => new Date(Date.now() - n * 86400000).toISOString();

export default async function Plataforma() {
  if (!(await esPlataformaAdmin())) redirect("/inicio");
  const supabase = await crearClienteServidor();
  const [{ data: empresas }, { data: planes }, { data: pagos }, { data: configs }] = await Promise.all([
    supabase.from("empresas").select("id, nombre, slug, es_demo, whatsapp, telefono, suscripciones(plan_id, pagado_hasta, suspendida, nota_interna, precio_mensual_personalizado)").order("nombre"),
    supabase.from("planes").select("id, nombre, precio_mensual, precio_anual, max_sedes, max_usuarios, activo, tienda_en_linea, destacado, descripcion, caracteristicas").order("orden"),
    supabase.from("pagos_suscripcion").select("monto, created_at").gte("created_at", haceDias(30)),
    supabase.from("config_dian").select("*"),
  ]);
  const filas = ((empresas ?? []) as unknown as (Fila & { es_demo: boolean })[]).filter((f) => !f.es_demo);
  const estados = await Promise.all(filas.map((f) => supabase.rpc("estado_de_suscripcion", { p_empresa: f.id })));
  // Superadministradoras de cada cliente con su correo (solo visible para el dueño de la plataforma).
  const admin = crearClienteAdmin();
  const { data: superadmins } = await admin.from("perfiles").select("id, empresa_id, nombre").eq("rol", "superadmin");
  const { data: conLlave } = await admin.from("credenciales_dian").select("empresa_id");
  const tieneLlave = new Set((conLlave ?? []).map((c) => c.empresa_id));
  const [{ data: cobro }, { data: porRevisar }, { data: invitaciones }] = await Promise.all([
    admin.from("config_plataforma").select("llave_breb, titular, instrucciones").eq("id", 1).maybeSingle(),
    admin.from("reportes_pago").select("id, empresa_id, tipo, meses, plan_id, monto, referencia, comprobante, created_at, empresas(nombre)").eq("estado", "en_revision").order("created_at"),
    admin.from("invitaciones_demo").select("id, nombre, expira_at, revocada, usos, ultimo_uso").eq("revocada", false).gt("expira_at", new Date().toISOString()).order("created_at", { ascending: false }),
  ]);
  const comprobantes = new Map(await Promise.all((porRevisar ?? []).filter((r) => r.comprobante).map(async (r) =>
    [r.id, (await admin.storage.from("comprobantes").createSignedUrl(r.comprobante as string, 3600)).data?.signedUrl ?? null] as const)));
  const correos = new Map(await Promise.all((superadmins ?? []).map(async (u) => [u.id, (await admin.auth.admin.getUserById(u.id)).data.user?.email ?? ""] as const)));
  const precioPlan = (id?: string) => planes?.find((p) => p.id === id)?.precio_mensual ?? 0;
  const precio = (sus: Fila["suscripciones"]) => sus?.precio_mensual_personalizado ?? precioPlan(sus?.plan_id);
  const nombrePlan = (id?: string) => planes?.find((p) => p.id === id)?.nombre ?? id;
  const mrr = filas.reduce((a, f) => a + precio(f.suscripciones), 0);
  const cobrado30 = (pagos ?? []).reduce((a, p) => a + p.monto, 0);

  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado
        titulo="Plataforma"
        acciones={
          <>
            <Link href="/plataforma/demo" title="Abre la empresa demo con datos ficticios para probar cada rol" className="flex h-10 items-center rounded-full border-0 bg-icon-btn px-4 text-sm text-text no-underline">Demo</Link>
            <Lampara />
            <form action={cerrarSesion}><button type="submit" className="h-10 rounded-full border-0 bg-icon-btn px-4 text-sm text-text">Salir</button></form>
          </>
        }
      />
      <main className="vidrio relative z-[2] mx-auto mt-[-44px] flex max-w-[1220px] flex-col gap-5 rounded-[40px] border border-borde bg-panel px-[clamp(16px,2.4vw,28px)] pb-7 pt-[76px] shadow-suave max-md:mt-3.5 max-md:pt-6">
        <p className="m-0 text-[15px] text-muted">Tu panel como dueño del sistema: clientes, mensualidades y bloqueos.</p>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
          <section className="inv animate-bi flex flex-col gap-2 rounded-3xl p-5">
            <span className="text-base font-medium">Ingreso mensual recurrente</span>
            <span className="text-[34px] font-light">{formatoCOP(mrr)}</span>
          </section>
          <Tarjeta delay={0.06}><TituloTarjeta titulo="Cobrado en 30 días" /><span className="text-[34px] font-light">{formatoCOP(cobrado30)}</span></Tarjeta>
          <Tarjeta delay={0.12}><TituloTarjeta titulo="Clientes" /><span className="text-[34px] font-light">{filas.length}</span></Tarjeta>
          <Tarjeta delay={0.18}>
            <TituloTarjeta titulo="Con atraso" />
            <span className="text-[34px] font-light">{estados.filter((e) => ["gracia", "solo_lectura", "suspendida"].includes(e.data as string)).length}</span>
          </Tarjeta>
        </div>

        {(porRevisar ?? []).length > 0 && (
          <Tarjeta delay={0.2}>
            <TituloTarjeta titulo="Pagos por revisar" sub="Confirma en tu banco que llegó el dinero y aprueba. Al aprobar, la mensualidad queda al día." />
            {(porRevisar ?? []).map((r) => {
              const emp = (r.empresas as unknown as { nombre: string } | null)?.nombre ?? "Joyería";
              const url = comprobantes.get(r.id);
              return (
                <div key={r.id} className="flex flex-col gap-3 border-t border-line py-3 md:flex-row md:items-start md:justify-between">
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">{emp} · {formatoCOP(r.monto)}</span>
                    <span className="text-xs text-muted">
                      {r.tipo === "subida" ? `Subida al plan ${nombrePlan(r.plan_id ?? undefined)}` : r.meses === 12 ? "Mensualidad 1 año" : "Mensualidad 1 mes"} · {formatoFecha(r.created_at.slice(0, 10))}
                      {r.referencia ? ` · ref. ${r.referencia}` : ""}
                    </span>
                    {url && <a href={url} target="_blank" rel="noreferrer" className="text-sm text-teal">Ver comprobante</a>}
                    {r.comprobante && !url && <span className="text-xs text-muted">No se pudo abrir el comprobante.</span>}
                  </span>
                  <div className="flex flex-wrap items-start gap-2">
                    <FormAccion accion={aprobarReportePago} boton="Aprobar" className="!gap-2">
                      <input type="hidden" name="id" value={r.id} />
                    </FormAccion>
                    <FormAccion accion={rechazarReportePago} boton="Rechazar" variante="fantasma" className="!gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <input name="nota" required maxLength={200} placeholder="Motivo (lo verá la joyería)" className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-text" />
                    </FormAccion>
                  </div>
                </div>
              );
            })}
          </Tarjeta>
        )}

        {filas.map((f, i) => {
          const est = (estados[i]?.data ?? "solo_lectura") as EstadoSuscripcion;
          const sus = f.suscripciones;
          return (
            <Tarjeta key={f.id} delay={0.2 + i * 0.05}>
              <TituloTarjeta titulo={f.nombre} sub={sus ? `Plan ${nombrePlan(sus.plan_id)} · ${formatoCOP(precio(sus))}/mes${sus.precio_mensual_personalizado !== null ? " (precio propio)" : ""} · pagada hasta ${formatoFecha(sus.pagado_hasta)}` : "Sin suscripción"}>
                <Pildora tono={ESTADO_TEXTO[est].tono}>{ESTADO_TEXTO[est].texto}</Pildora>
              </TituloTarjeta>
              {sus?.nota_interna && <span className="text-xs text-muted">Nota: {sus.nota_interna}</span>}
              {sus && ["por_vencer", "gracia", "solo_lectura"].includes(est) && (f.whatsapp || f.telefono) && (
                <a href={enlaceWhatsApp(f.whatsapp || f.telefono, est === "por_vencer"
                    ? `Hola, te escribimos de ${NOMBRE_PLATAFORMA}. La mensualidad de ${f.nombre} (${formatoCOP(precio(sus))}) vence el ${formatoFecha(sus.pagado_hasta)}. Puedes pagarla desde Ajustes > Mensualidad. ¡Gracias!`
                    : `Hola, te escribimos de ${NOMBRE_PLATAFORMA}. La mensualidad de ${f.nombre} venció el ${formatoFecha(sus.pagado_hasta)}. Para evitar que el sistema quede en solo lectura, págala desde Ajustes > Mensualidad. ¡Gracias!`)}
                  target="_blank" rel="noreferrer" className="bg-teal inline-flex h-10 self-start items-center rounded-full px-4 text-sm text-white no-underline">Recordar mensualidad por WhatsApp</a>
              )}
              <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
                <FormAccion accion={registrarPagoManual} boton="Registrar pago" className="rounded-2xl bg-chip p-4">
                  <input type="hidden" name="empresa_id" value={f.id} />
                  <div className="grid grid-cols-3 gap-3">
                    <Campo etiqueta="Meses" name="meses" type="number" min="1" max="24" defaultValue="1" />
                    <Campo etiqueta="Monto (COP)" name="monto" type="number" min="0" defaultValue={String(precio(sus))} />
                    <Selector etiqueta="Tipo" name="proveedor" defaultValue="manual">
                      <option value="manual">Pago manual</option>
                      <option value="cortesia">Cortesía</option>
                    </Selector>
                  </div>
                </FormAccion>
                <FormAccion accion={ajustarSuscripcion} boton="Aplicar ajuste" className="rounded-2xl bg-chip p-4">
                  <input type="hidden" name="empresa_id" value={f.id} />
                  <div className="grid grid-cols-2 gap-3">
                    <Campo etiqueta="Días extra" name="dias_extra" type="number" defaultValue="0" />
                    <Selector etiqueta="Suspensión manual" name="suspendida" defaultValue={sus?.suspendida ? "si" : "no"}>
                      <option value="no">Sin suspender</option>
                      <option value="si">Suspendida</option>
                    </Selector>
                  </div>
                  <Campo etiqueta="Nota interna" name="nota" defaultValue={sus?.nota_interna ?? ""} />
                </FormAccion>
                {(superadmins ?? []).filter((u) => u.empresa_id === f.id).map((u) => (
                  <FormAccion key={u.id} accion={actualizarAccesoCliente} boton="Guardar acceso" className="rounded-2xl bg-chip p-4">
                    <input type="hidden" name="perfil_id" value={u.id} />
                    <span className="text-sm font-medium">Acceso de la superadministradora</span>
                    <div className="grid grid-cols-2 gap-3">
                      <Campo etiqueta="Nombre" name="nombre" required defaultValue={u.nombre} />
                      <Campo etiqueta="Correo" name="email" type="email" required defaultValue={correos.get(u.id) ?? ""} />
                    </div>
                    <label className="flex items-center gap-2 text-sm text-muted">
                      <input type="checkbox" name="nueva_clave" value="si" className="size-4 accent-[var(--teal)]" />
                      Generar una contraseña temporal nueva
                    </label>
                  </FormAccion>
                ))}
                {(() => {
                  const c = configs?.find((x) => x.empresa_id === f.id);
                  return (
                    <FormAccion accion={guardarConfigDian} boton="Guardar facturación" className="rounded-2xl bg-chip p-4">
                      <input type="hidden" name="empresa_id" value={f.id} />
                      <span className="flex items-center justify-between text-sm font-medium">Facturación electrónica DIAN · MATIAS
                        <Pildora tono={c?.activo ? (c.ambiente === "produccion" ? "ok" : "warn") : "neutro"}>{c?.activo ? (c.ambiente === "produccion" ? "Producción" : "Pruebas") : "Inactiva"}</Pildora>
                      </span>
                      <div className="grid grid-cols-2 gap-3">
                        <Selector etiqueta="Ambiente" name="ambiente" defaultValue={c?.ambiente ?? "pruebas"}>
                          <option value="pruebas">Pruebas (sandbox)</option>
                          <option value="produccion">Producción</option>
                        </Selector>
                        <Campo etiqueta="Caja / terminal" name="terminal" defaultValue={c?.terminal ?? "CAJA-1"} />
                        <Campo etiqueta="URL de la API" name="api_url" className="col-span-2" defaultValue={c?.api_url ?? "https://sandbox-api.matias-api.com/api/ubl2.1"} />
                        <Campo etiqueta={tieneLlave.has(f.id) ? "Llave (token) · guardada, vacío = no cambiar" : "Llave (token) de MATIAS"} name="token" type="password" autoComplete="off" className="col-span-2" />
                        <Campo etiqueta="Resolución DIAN" name="resolucion_numero" defaultValue={c?.resolucion_numero ?? ""} />
                        <Campo etiqueta="Prefijo" name="prefijo" defaultValue={c?.prefijo ?? ""} />
                        <Campo etiqueta="Rango desde" name="numero_desde" type="number" min="1" defaultValue={c?.numero_desde ?? ""} />
                        <Campo etiqueta="Rango hasta" name="numero_hasta" type="number" min="1" defaultValue={c?.numero_hasta ?? ""} />
                        <Campo etiqueta="Siguiente número" name="siguiente_numero" type="number" min="1" defaultValue={c?.siguiente_numero ?? ""} />
                        <Campo etiqueta="Vigente hasta" name="vigente_hasta" type="date" defaultValue={c?.vigente_hasta ?? ""} />
                        <input type="hidden" name="vigente_desde" value={c?.vigente_desde ?? ""} />
                      </div>
                      <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="activo" defaultChecked={c?.activo ?? false} className="size-4 accent-[var(--teal)]" /> Activa</label>
                      <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="envio_automatico" defaultChecked={c?.envio_automatico ?? true} className="size-4 accent-[var(--teal)]" /> Enviar automáticamente al cobrar</label>
                    </FormAccion>
                  );
                })()}
                {sus && (
                  <FormAccion accion={cambiarPlanCliente} boton="Guardar plan y precio" className="rounded-2xl bg-chip p-4">
                    <input type="hidden" name="empresa_id" value={f.id} />
                    <div className="grid grid-cols-2 gap-3">
                      <Selector etiqueta="Plan" name="plan_id" defaultValue={sus.plan_id}>
                        {(planes ?? []).map((p) => <option key={p.id} value={p.id}>{p.nombre} · {p.max_sedes} sedes</option>)}
                      </Selector>
                      <Campo etiqueta="Precio mensual propio (COP)" name="precio_mensual_personalizado" type="number" min="0"
                        defaultValue={sus.precio_mensual_personalizado?.toString() ?? ""} placeholder={`Vacío = ${formatoCOP(precioPlan(sus.plan_id))}`} />
                    </div>
                  </FormAccion>
                )}
              </div>
            </Tarjeta>
          );
        })}

        <Tarjeta delay={0.26}>
          <TituloTarjeta titulo="Invitar a ver la demo" sub="Crea un enlace para un cliente: elige un carné y entra a la joyería de ejemplo sin correo ni contraseña. No ve tu panel ni datos reales." />
          <FormAccion accion={crearInvitacionDemo} boton="Crear enlace">
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
              <Campo etiqueta="Para quién" name="nombre" required placeholder="Leidy de Leanyis" />
              <Campo etiqueta="Días que dura" name="dias" type="number" min="1" max="60" defaultValue="7" />
            </div>
          </FormAccion>
          {(invitaciones ?? []).map((v) => (
            <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2.5 text-sm">
              <span className="flex flex-col">
                <span className="font-medium">{v.nombre}</span>
                <span className="text-xs text-muted">Vence el {formatoFecha(v.expira_at.slice(0, 10))} · {v.usos ? `abierto ${v.usos} ${v.usos === 1 ? "vez" : "veces"}` : "aún no lo abre"}</span>
              </span>
              <form action={revocarInvitacionDemo.bind(null, v.id)}>
                <button type="submit" className="h-9 rounded-full border border-line bg-transparent px-3.5 text-sm text-text hover:bg-chip">Desactivar</button>
              </form>
            </div>
          ))}
        </Tarjeta>

        <Tarjeta delay={0.28}>
          <TituloTarjeta titulo="Cobro con llave Bre-B" sub="Las joyerías pagan la mensualidad a esta llave desde su banco y tú apruebas cada pago arriba." />
          <FormAccion accion={guardarCobroLlave} boton="Guardar llave">
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
              <Campo etiqueta="Llave Bre-B" name="llave_breb" defaultValue={cobro?.llave_breb ?? ""} placeholder="@tullave, celular, correo o cédula" />
              <Campo etiqueta="A nombre de" name="titular" defaultValue={cobro?.titular ?? ""} placeholder={NOMBRE_PLATAFORMA} />
              <Campo etiqueta="Indicación extra (opcional)" name="instrucciones" defaultValue={cobro?.instrucciones ?? ""} placeholder="Ej.: en la descripción pon el nombre de tu joyería" />
            </div>
          </FormAccion>
        </Tarjeta>

        <Tarjeta delay={0.3}>
          <TituloTarjeta titulo="Nueva joyería" sub="Crea la empresa, su primera sede y el acceso de la superadministradora" />
          <FormAccion accion={crearEmpresa} boton="Crear cliente">
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
              <Campo etiqueta="Nombre comercial" name="nombre" required />
              <Campo etiqueta="Identificador (para la tienda)" name="slug" required placeholder="mi-joyeria" />
              <Selector etiqueta="Plan" name="plan_id">
                {(planes ?? []).filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre} · {formatoCOP(p.precio_mensual)} · {p.max_sedes} sedes</option>)}
              </Selector>
              <Campo etiqueta="Precio mensual propio (opcional)" name="precio_mensual_personalizado" type="number" min="0" placeholder="Vacío = precio del plan" />
              <Campo etiqueta="Días de prueba" name="dias_prueba" type="number" defaultValue="15" />
              <Campo etiqueta="Primera sede" name="sede" required defaultValue="Sede Principal" />
              <Campo etiqueta="Nombre superadmin" name="admin_nombre" required />
              <Campo etiqueta="Correo superadmin" name="admin_email" type="email" required />
            </div>
          </FormAccion>
        </Tarjeta>

        <Tarjeta delay={0.35}>
          <TituloTarjeta titulo="Planes" sub="Precios y límites de sedes y usuarios. Un cliente con precio propio no cambia al editar el plan." />
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
            {[...(planes ?? []), null].map((p) => (
              <FormAccion key={p?.id ?? "nuevo"} accion={guardarPlan} boton={p ? "Guardar plan" : "Crear plan"} className="rounded-2xl bg-chip p-4">
                <div className="grid grid-cols-2 gap-3">
                  {p ? <input type="hidden" name="id" value={p.id} /> : <Campo etiqueta="Código (ej. a-la-medida)" name="id" required />}
                  <Campo etiqueta="Nombre" name="nombre" required defaultValue={p?.nombre ?? ""} />
                  <Campo etiqueta="Precio mensual (COP)" name="precio_mensual" type="number" min="0" required defaultValue={p ? String(p.precio_mensual) : ""} />
                  <Campo etiqueta="Precio anual (opcional)" name="precio_anual" type="number" min="0" defaultValue={p?.precio_anual?.toString() ?? ""} />
                  <Campo etiqueta="Máx. sedes" name="max_sedes" type="number" min="1" required defaultValue={String(p?.max_sedes ?? 2)} />
                  <Campo etiqueta="Máx. usuarios" name="max_usuarios" type="number" min="1" required defaultValue={String(p?.max_usuarios ?? 15)} />
                  <Selector etiqueta="Disponible para clientes" name="activo" defaultValue={p?.activo === false ? "no" : "si"}>
                    <option value="si">Sí</option>
                    <option value="no">No</option>
                  </Selector>
                  <Selector etiqueta="Incluye tienda en línea" name="tienda_en_linea" defaultValue={p?.tienda_en_linea ? "si" : "no"}>
                    <option value="si">Sí</option>
                    <option value="no">No</option>
                  </Selector>
                  <Selector etiqueta="Marcar como «Más elegido»" name="destacado" defaultValue={p?.destacado ? "si" : "no"}>
                    <option value="no">No</option>
                    <option value="si">Sí</option>
                  </Selector>
                  <Campo etiqueta="Descripción corta" name="descripcion" maxLength={200} defaultValue={p?.descripcion ?? ""} className="col-span-2" />
                  <label className="col-span-2 flex flex-col gap-1.5 text-sm">
                    <span className="text-xs text-muted">Lo que incluye (una línea por cada punto)</span>
                    <textarea name="caracteristicas" rows={4} maxLength={1000} defaultValue={(p?.caracteristicas ?? []).join("\n")}
                      className="rounded-3xl border border-borde bg-input px-4 py-2.5 font-[inherit] text-sm text-text outline-none focus:border-teal" />
                  </label>
                </div>
              </FormAccion>
            ))}
          </div>
        </Tarjeta>
      </main>
    </div>
  );
}
