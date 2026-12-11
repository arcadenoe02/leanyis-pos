import type { Metadata } from "next";
import Link from "next/link";
import { EditorHorario } from "@/components/equipo/editor-horario";
import { FormAccion } from "@/components/form-accion";
import { Boton, Campo, Intro, Pildora, Selector, Tarjeta, TituloTarjeta, formatoFecha, type Tono } from "@/components/ui";
import { corregirTurno, decidirExtra, guardarHorario, marcarEntrada, marcarSalida } from "@/lib/acciones/turnos";
import { DIAS, fechaLocal, horaCorta, horas, horasDecimal, hoyBogota, lunesDe, sumarDias } from "@/lib/formato";
import { NOMBRE_ROL, type Rol } from "@/lib/permisos";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Equipo" };

type Persona = { id: string; nombre: string; rol: Rol; sede_id: string | null };
type Horario = { perfil_id: string; dia: number; descanso: boolean; entrada: string | null; salida: string | null; almuerzo_min: number };
type Turno = { id: string; perfil_id: string; sede_id: string; entrada_at: string; salida_at: string | null; origen: string; nota: string | null };
type Extra = { id: string; perfil_id: string; fecha: string; minutos_diurna: number; minutos_nocturna: number; dominical: boolean; estado: string };

const VISTAS = [["hoy", "Hoy"], ["semana", "Semana"], ["horarios", "Horarios"], ["extras", "Horas extra"], ["nomina", "Nómina"]] as const;
const ahoraMs = () => Date.now();

function minTrabajados(t: Turno, hs: Horario[], ahora: number) {
  const fin = t.salida_at ? new Date(t.salida_at).getTime() : ahora;
  const dia = (new Date(fechaLocal(t.entrada_at) + "T12:00:00Z").getUTCDay() + 6) % 7 + 1;
  const h = hs.find((x) => x.perfil_id === t.perfil_id && x.dia === dia && !x.descanso);
  const bruto = Math.round((fin - new Date(t.entrada_at).getTime()) / 60000);
  return Math.max(bruto - (t.salida_at && bruto > 300 ? h?.almuerzo_min ?? 0 : 0), 0);
}

export default async function Equipo({ searchParams }: PageProps<"/equipo">) {
  const s = await exigirModulo("equipo");
  const sp = (await searchParams) as Record<string, string>;
  const gestiona = ["superadmin", "admin", "contador"].includes(s.perfil.rol);
  const edita = ["superadmin", "admin"].includes(s.perfil.rol);
  const vista = gestiona ? (sp.v ?? "hoy") : "mio";
  const hoy = hoyBogota();
  const lunes = lunesDe(sp.s ?? hoy);
  const domingo = sumarDias(lunes, 6);
  const supabase = await crearClienteServidor();
  const ahora = ahoraMs();

  const [{ data: personasD }, { data: horariosD }, { data: turnosD }, { data: extrasD }, { data: sedes }, { data: emp }, { data: fest }, { data: abierto }] = await Promise.all([
    supabase.from("perfiles").select("id, nombre, rol, sede_id").eq("activo", true).order("nombre"),
    supabase.from("horarios").select("perfil_id, dia, descanso, entrada, salida, almuerzo_min"),
    supabase.from("turnos").select("id, perfil_id, sede_id, entrada_at, salida_at, origen, nota")
      .gte("entrada_at", `${sumarDias(lunes, -1)}T00:00:00-05:00`).lte("entrada_at", `${sumarDias(domingo, 1)}T00:00:00-05:00`).order("entrada_at"),
    supabase.from("horas_extra").select("id, perfil_id, fecha, minutos_diurna, minutos_nocturna, dominical, estado").order("fecha", { ascending: false }).limit(200),
    supabase.from("sedes").select("id, nombre").eq("activa", true).order("created_at"),
    supabase.from("empresas").select("jornada_semanal_horas, tolerancia_llegada_min, max_extra_semana_horas").eq("id", s.empresa.id).single(),
    supabase.rpc("festivos_co", { p_anio: Number(lunes.slice(0, 4)) }),
    supabase.from("turnos").select("id, entrada_at, sede_id").eq("perfil_id", s.userId).is("salida_at", null).maybeSingle(),
  ]);
  const personas = (personasD ?? []) as Persona[];
  const hs = (horariosD ?? []) as Horario[];
  const turnos = ((turnosD ?? []) as Turno[]).filter((t) => fechaLocal(t.entrada_at) >= lunes && fechaLocal(t.entrada_at) <= domingo);
  const extras = (extrasD ?? []) as Extra[];
  const jornada = Number(emp?.jornada_semanal_horas ?? 42);
  const festivos = new Map(((fest ?? []) as { fecha: string; nombre: string }[]).map((f) => [f.fecha, f.nombre]));
  const nombreSede = (id: string | null) => sedes?.find((x) => x.id === id)?.nombre ?? "Todas las sedes";
  const nombre = (id: string) => personas.find((p) => p.id === id)?.nombre ?? "—";
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  const delDia = (pid: string, f: string) => turnos.filter((t) => t.perfil_id === pid && fechaLocal(t.entrada_at) === f);
  const horarioDe = (pid: string, dia: number) => hs.find((h) => h.perfil_id === pid && h.dia === dia);
  const programadoSemana = (pid: string) => hs.filter((h) => h.perfil_id === pid && !h.descanso && h.entrada && h.salida)
    .reduce((a, h) => { const [x, y] = h.entrada!.split(":").map(Number), [z, w] = h.salida!.split(":").map(Number); return a + z * 60 + w - x * 60 - y - h.almuerzo_min; }, 0);
  const trabajadoSemana = (pid: string) => turnos.filter((t) => t.perfil_id === pid).reduce((a, t) => a + minTrabajados(t, hs, ahora), 0);

  // ---------- Mi turno ----------
  const misTurnos = turnos.filter((t) => t.perfil_id === s.userId);
  const miSemana = misTurnos.reduce((a, t) => a + minTrabajados(t, hs, ahora), 0);
  const misExtras = extras.filter((e) => e.perfil_id === s.userId).slice(0, 5);
  const miHorarioHoy = horarioDe(s.userId, (new Date(hoy + "T12:00:00Z").getUTCDay() + 6) % 7 + 1);

  const miTurno = (
    <Tarjeta delay={0.05} className="inv border-0">
      <div className="flex items-start justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-base font-medium">Mi turno</span>
          <span className="text-xs text-inv-muted">
            {nombreSede(abierto?.sede_id ?? s.perfil.sede_id)} · {miHorarioHoy ? (miHorarioHoy.descanso ? "hoy es tu día de descanso" : `hoy ${miHorarioHoy.entrada?.slice(0, 5)} a ${miHorarioHoy.salida?.slice(0, 5)}`) : "sin horario asignado"}
          </span>
        </span>
        <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs">{abierto ? `En turno desde ${horaCorta(abierto.entrada_at)}` : "Fuera de turno"}</span>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <span className="flex flex-col"><span className="text-[34px] font-light">{horas(miSemana)}</span><span className="text-xs text-inv-muted">esta semana de {jornada} h</span></span>
        <FormAccion accion={abierto ? marcarSalida : marcarEntrada} boton={abierto ? "Marcar salida" : "Marcar entrada"} deshabilitado={!abierto && !s.puedeEscribir}>
          <input type="hidden" name="sede_id" value={s.perfil.sede_id ?? ""} />
        </FormAccion>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Horas de la semana" aria-valuenow={Math.round(miSemana / 60)} aria-valuemax={jornada}>
        <div className="h-full rounded-full bg-[#6FC7BF]" style={{ width: `${Math.min((miSemana / 60 / jornada) * 100, 100)}%` }} />
      </div>
    </Tarjeta>
  );

  if (!gestiona) {
    return (
      <div className="flex flex-col gap-5">
        <Intro>Tu entrada y salida, tu horario de la semana y tus horas extra.</Intro>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
          {miTurno}
          <Tarjeta delay={0.1}>
            <TituloTarjeta titulo="Mi semana" sub={`${formatoFecha(lunes)} al ${formatoFecha(domingo)}`} />
            {dias.map((f, i) => {
              const h = horarioDe(s.userId, i + 1);
              const min = delDia(s.userId, f).reduce((a, t) => a + minTrabajados(t, hs, ahora), 0);
              return (
                <div key={f} className="flex items-center justify-between border-t border-line py-2 text-sm">
                  <span>{DIAS[i]} {f.slice(8)}{festivos.has(f) ? " · festivo" : ""}</span>
                  <span className="text-muted">{h?.descanso ? "Descanso" : h ? `${h.entrada?.slice(0, 5)}–${h.salida?.slice(0, 5)}` : "—"}</span>
                  <span className="w-16 text-right font-medium">{min ? horas(min) : ""}</span>
                </div>
              );
            })}
          </Tarjeta>
        </div>
        <Tarjeta delay={0.15}>
          <TituloTarjeta titulo="Mis horas extra" sub="Las aprueba la administración" />
          {misExtras.length === 0 && <span className="text-sm text-muted">Sin horas extra registradas.</span>}
          {misExtras.map((e) => (
            <div key={e.id} className="flex items-center justify-between border-t border-line py-2 text-sm">
              <span>{formatoFecha(e.fecha)}{e.dominical ? " · dominical" : ""}</span>
              <span>{horas(e.minutos_diurna + e.minutos_nocturna)}</span>
              <Pildora tono={e.estado === "aprobada" ? "ok" : e.estado === "pendiente" ? "warn" : "bad"}>{e.estado}</Pildora>
            </div>
          ))}
        </Tarjeta>
      </div>
    );
  }

  const nav = (s2: string) => `/equipo?v=${vista}&s=${s2}`;
  const pendientes = extras.filter((e) => e.estado === "pendiente");

  return (
    <div className="flex flex-col gap-5">
      <Intro
        acciones={
          <span className="flex items-center gap-1 rounded-full border border-ghost-border bg-ghost p-1 text-sm">
            <Link href={nav(sumarDias(lunes, -7))} aria-label="Semana anterior" className="flex size-8 items-center justify-center rounded-full text-text no-underline">‹</Link>
            <span className="px-2">{formatoFecha(lunes)} – {formatoFecha(domingo)}</span>
            <Link href={nav(sumarDias(lunes, 7))} aria-label="Semana siguiente" className="flex size-8 items-center justify-center rounded-full text-text no-underline">›</Link>
          </span>
        }
      >
        Entrada y salida, horarios, descanso, jornada de {jornada} h y horas extra.
      </Intro>
      <nav aria-label="Vistas" className="ns flex gap-6 overflow-x-auto border-b border-line">
        {VISTAS.map(([k, n]) => (
          <Link key={k} href={`/equipo?v=${k}&s=${lunes}`} aria-current={vista === k ? "page" : undefined}
            className={`whitespace-nowrap pb-3 no-underline ${vista === k ? "border-b-[1.5px] border-text font-medium text-text" : "text-muted hover:text-text"}`}>
            {n}{k === "extras" && pendientes.length > 0 ? ` (${pendientes.length})` : ""}
          </Link>
        ))}
      </nav>

      {vista === "hoy" && (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
          {miTurno}
          <Tarjeta delay={0.1} className="[grid-column:span_2] max-md:[grid-column:auto]">
            <TituloTarjeta titulo="El equipo hoy" sub={`${formatoFecha(hoy)}${festivos.has(hoy) ? ` · festivo: ${festivos.get(hoy)}` : ""}`} />
            {personas.map((p) => {
              const dia = (new Date(hoy + "T12:00:00Z").getUTCDay() + 6) % 7 + 1;
              const h = horarioDe(p.id, dia);
              const ts = delDia(p.id, hoy);
              const t = ts[ts.length - 1];
              let estado: [string, Tono];
              if (t && !t.salida_at) {
                const tarde = h?.entrada && !h.descanso ? Math.round((new Date(t.entrada_at).getTime() - new Date(`${hoy}T${h.entrada.slice(0, 5)}:00-05:00`).getTime()) / 60000) : 0;
                estado = tarde > (emp?.tolerancia_llegada_min ?? 10) ? [`Llegó ${horaCorta(t.entrada_at)} · ${tarde} min tarde`, "warn"] : [`En turno desde ${horaCorta(t.entrada_at)}`, "ok"];
              } else if (t) estado = [`Salió ${horaCorta(t.salida_at!)}`, "neutro"];
              else if (h?.descanso) estado = ["Descanso", "neutro"];
              else if (h?.entrada && ahora > new Date(`${hoy}T${h.entrada.slice(0, 5)}:00-05:00`).getTime() + (emp?.tolerancia_llegada_min ?? 10) * 60000) estado = ["No ha llegado", "bad"];
              else estado = [h ? `Entra ${h.entrada?.slice(0, 5)}` : "Sin horario", "neutro"];
              return (
                <div key={p.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
                  <span className="flex flex-col"><span className="font-medium">{p.nombre}</span><span className="text-xs text-muted">{NOMBRE_ROL[p.rol]} · {nombreSede(p.sede_id)}</span></span>
                  <Pildora tono={estado[1]}>{estado[0]}</Pildora>
                </div>
              );
            })}
          </Tarjeta>
        </div>
      )}

      {vista === "semana" && (
        <Tarjeta delay={0.05}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-sm">
              <thead>
                <tr className="text-xs text-muted">
                  <th className="py-2 text-left font-normal">Persona</th>
                  {dias.map((f, i) => <th key={f} className="py-2 font-normal">{DIAS[i]} {f.slice(8)}{festivos.has(f) && <span className="block text-[10px] text-teal-ink">festivo</span>}</th>)}
                  <th className="py-2 text-right font-normal">Total</th>
                  <th className="py-2 text-right font-normal">Estado</th>
                </tr>
              </thead>
              <tbody>
                {personas.map((p) => {
                  const tot = trabajadoSemana(p.id);
                  const prog = programadoSemana(p.id);
                  const dif = tot - Math.min(prog || jornada * 60, jornada * 60);
                  return (
                    <tr key={p.id} className="border-t border-line">
                      <td className="py-2.5"><span className="flex flex-col"><span className="font-medium">{p.nombre}</span><span className="text-xs text-muted">{nombreSede(p.sede_id)}</span></span></td>
                      {dias.map((f, i) => {
                        const h = horarioDe(p.id, i + 1);
                        const min = delDia(p.id, f).reduce((a, t) => a + minTrabajados(t, hs, ahora), 0);
                        return (
                          <td key={f} className="px-1 py-2.5 text-center">
                            {h?.descanso && !min ? <span className="inline-block rounded-full bg-teal px-2 py-1 text-[11px] text-white">Descanso</span>
                              : <span className={`inline-block min-w-12 rounded-full px-2 py-1 text-xs ${min ? "bg-chip" : "text-muted"}`}>{min ? horas(min) : "—"}</span>}
                          </td>
                        );
                      })}
                      <td className="py-2.5 text-right">{horas(tot)} / {jornada} h</td>
                      <td className="py-2.5 text-right">
                        <Pildora tono={dif > 0 ? "bad" : dif === 0 ? "ok" : "warn"}>{dif > 0 ? `+${horas(dif)} extra` : dif === 0 ? "Completa" : `Faltan ${horas(-dif)}`}</Pildora>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      )}

      {vista === "horarios" && (() => {
        const sel = personas.find((p) => p.id === sp.p) ?? personas[0];
        const inicial = [1, 2, 3, 4, 5, 6, 7].map((d) => {
          const h = horarioDe(sel?.id ?? "", d);
          return { dia: d, descanso: h ? h.descanso : d === 7, entrada: h?.entrada?.slice(0, 5) ?? "09:00", salida: h?.salida?.slice(0, 5) ?? "17:00", almuerzo_min: h?.almuerzo_min ?? 60 };
        });
        return (
          <div className="flex flex-wrap items-start gap-4">
            <Tarjeta delay={0.05} className="flex-[1_1_240px]">
              <TituloTarjeta titulo="Personas" sub="Horas programadas por semana" />
              {personas.map((p) => (
                <Link key={p.id} href={`/equipo?v=horarios&s=${lunes}&p=${p.id}`} aria-current={p.id === sel?.id ? "true" : undefined}
                  className={`flex items-center justify-between rounded-2xl px-3 py-2 text-sm no-underline ${p.id === sel?.id ? "bg-chip font-medium text-text" : "text-text"}`}>
                  <span>{p.nombre}</span><span className="text-muted">{programadoSemana(p.id) ? horas(programadoSemana(p.id)) : "Sin horario"}</span>
                </Link>
              ))}
            </Tarjeta>
            {sel && (
              <Tarjeta delay={0.1} className="flex-[2_1_440px]">
                <TituloTarjeta titulo={`Horario de ${sel.nombre}`} sub="Se repite cada semana. Marca al menos un día de descanso." />
                {edita ? (
                  <FormAccion key={sel.id} accion={guardarHorario} boton="Guardar horario" deshabilitado={!s.puedeEscribir}>
                    <input type="hidden" name="perfil_id" value={sel.id} />
                    <EditorHorario inicial={inicial} jornada={jornada} />
                  </FormAccion>
                ) : <p className="m-0 text-sm text-muted">Solo la administración modifica horarios.</p>}
              </Tarjeta>
            )}
          </div>
        );
      })()}

      {vista === "extras" && (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
          <Tarjeta delay={0.05}>
            <TituloTarjeta titulo="Por aprobar" sub={`Se generan al marcar la salida. Límite legal: 2 h al día y ${emp?.max_extra_semana_horas ?? 12} h a la semana.`} />
            {pendientes.length === 0 && <span className="text-sm text-muted">No hay horas extra pendientes.</span>}
            {pendientes.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2.5 text-sm">
                <span className="flex flex-col">
                  <span className="font-medium">{nombre(e.perfil_id)} · {horas(e.minutos_diurna + e.minutos_nocturna)}</span>
                  <span className="text-xs text-muted">{formatoFecha(e.fecha)} · {horas(e.minutos_diurna)} diurna, {horas(e.minutos_nocturna)} nocturna{e.dominical ? " · dominical/festivo" : ""}</span>
                </span>
                {edita && (
                  <span className="flex gap-2">
                    <form action={decidirExtra.bind(null, e.id, false)}><Boton type="submit" variante="fantasma" className="h-9" disabled={!s.puedeEscribir}>Rechazar</Boton></form>
                    <form action={decidirExtra.bind(null, e.id, true)}><Boton type="submit" className="h-9" disabled={!s.puedeEscribir}>Aprobar</Boton></form>
                  </span>
                )}
              </div>
            ))}
          </Tarjeta>
          <Tarjeta delay={0.1}>
            <TituloTarjeta titulo="Historial" />
            {extras.filter((e) => e.estado !== "pendiente").slice(0, 30).map((e) => (
              <div key={e.id} className="flex items-center justify-between border-t border-line py-2 text-sm">
                <span>{nombre(e.perfil_id)} · {formatoFecha(e.fecha)}</span>
                <span className="flex items-center gap-2">{horas(e.minutos_diurna + e.minutos_nocturna)}<Pildora tono={e.estado === "aprobada" ? "ok" : "bad"}>{e.estado}</Pildora></span>
              </div>
            ))}
          </Tarjeta>
        </div>
      )}

      {vista === "nomina" && (await (async () => {
        const desde = sp.desde ?? `${hoy.slice(0, 8)}01`;
        const hasta = sp.hasta ?? hoy;
        const { data: rep } = await supabase.rpc("reporte_nomina", { p_desde: desde, p_hasta: hasta });
        const filas = (rep ?? []) as Record<string, number | string>[];
        const col = [["min_trabajados", "Trabajadas"], ["min_ord_diurnos", "Ordinarias"], ["min_ord_nocturnos", "Recargo nocturno"], ["min_ord_dominicales", "Dominical/festivo"],
          ["min_ord_dominicales_noct", "Dom. nocturno"], ["min_extra_diurna", "Extra diurna"], ["min_extra_nocturna", "Extra nocturna"], ["min_extra_dom_diurna", "Extra dom. diurna"], ["min_extra_dom_nocturna", "Extra dom. nocturna"]] as const;
        return (
          <>
            <Tarjeta delay={0.05}>
              <form className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="v" value="nomina" />
                <Campo etiqueta="Desde" name="desde" type="date" defaultValue={desde} />
                <Campo etiqueta="Hasta" name="hasta" type="date" defaultValue={hasta} />
                <Boton type="submit" variante="fantasma">Ver</Boton>
                <a href={`/api/reportes/nomina?desde=${desde}&hasta=${hasta}`} className="inline-flex h-[42px] items-center rounded-full bg-teal px-[18px] text-sm font-medium text-white no-underline">Descargar CSV</a>
              </form>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-sm">
                  <thead><tr className="text-xs text-muted"><th className="py-2 text-left font-normal">Persona</th>{col.map(([, n]) => <th key={n} className="py-2 text-right font-normal">{n}</th>)}<th className="py-2 text-right font-normal">Pend.</th></tr></thead>
                  <tbody>
                    {filas.map((f) => (
                      <tr key={String(f.perfil_id)} className="border-t border-line">
                        <td className="py-2.5 font-medium">{f.nombre}</td>
                        {col.map(([k]) => <td key={k} className="py-2.5 text-right">{Number(f[k]) ? horasDecimal(Number(f[k])) : "—"}</td>)}
                        <td className="py-2.5 text-right">{Number(f.extras_pendientes) ? <Pildora tono="warn">{f.extras_pendientes}</Pildora> : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="m-0 text-xs text-muted">Horas en decimales. Nocturno desde las 7 p. m.; dominical y festivo con recargo del 90 % (100 % desde julio de 2027). Las horas extra solo se pagan si están aprobadas. Valídalo con el contador antes de liquidar.</p>
            </Tarjeta>
            {edita && (
              <Tarjeta delay={0.1}>
                <TituloTarjeta titulo="Corregir o agregar un turno" sub="Para olvidos de marcación. Queda en la auditoría con el motivo." />
                <FormAccion accion={corregirTurno} boton="Guardar turno" deshabilitado={!s.puedeEscribir}>
                  <input type="hidden" name="turno_id" value="" />
                  <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]">
                    <Selector etiqueta="Persona" name="perfil_id">{personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</Selector>
                    <Selector etiqueta="Sede" name="sede_id">{(sedes ?? []).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</Selector>
                    <Campo etiqueta="Fecha" name="fecha" type="date" defaultValue={hoy} required />
                    <Campo etiqueta="Entrada" name="entrada" type="time" defaultValue="09:00" required />
                    <Campo etiqueta="Salida" name="salida" type="time" defaultValue="17:00" />
                  </div>
                  <Campo etiqueta="Motivo" name="nota" required placeholder="Olvidó marcar la salida" />
                </FormAccion>
              </Tarjeta>
            )}
          </>
        );
      })())}
    </div>
  );
}
