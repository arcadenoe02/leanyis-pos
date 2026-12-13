import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Campo, Pildora, Selector, Tarjeta, TituloTarjeta } from "@/components/ui";
import { aprobarEquipo, guardarHorario, marcarVistos, permitirHoy, revocarEquipo } from "@/lib/acciones/equipos";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Accesos" };

type Equipo = {
  id: string; codigo: string; nombre: string | null; tipo: string; estado: string; navegador: string | null; sede_id: string | null;
  solicitado_por: string | null; ultimo_usuario: string | null; ultimo_uso: string | null; visto: boolean; created_at: string;
};
const cuando = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "—";

export default async function Accesos() {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin" && s.perfil.rol !== "admin") redirect("/ajustes/suscripcion");
  const esDueña = s.perfil.rol === "superadmin";
  const supabase = await crearClienteServidor();
  const [{ data: equipos }, { data: sedes }, { data: perfiles }, { data: permisos }, { data: emp }] = await Promise.all([
    supabase.from("dispositivos").select("id, codigo, nombre, tipo, estado, navegador, sede_id, solicitado_por, ultimo_usuario, ultimo_uso, visto, created_at").order("created_at", { ascending: false }),
    supabase.from("sedes").select("id, nombre").eq("activa", true).order("nombre"),
    supabase.from("perfiles").select("id, nombre, rol"),
    supabase.from("permisos_equipo").select("dispositivo_id, perfil_id, hasta").gt("hasta", new Date().toISOString()),
    supabase.from("empresas").select("acceso_asesores_desde, acceso_asesores_hasta").maybeSingle(),
  ]);
  const lista = (equipos ?? []) as Equipo[];
  const quien = (id: string | null) => (perfiles ?? []).find((p) => p.id === id)?.nombre ?? "—";
  const sedeDe = (id: string | null) => (sedes ?? []).find((x) => x.id === id)?.nombre ?? "Todas las sedes";
  const misSedes = esDueña ? sedes ?? [] : (sedes ?? []).filter((x) => x.id === s.perfil.sede_id);
  const pendientes = lista.filter((e) => e.estado === "pendiente");
  const tienda = lista.filter((e) => e.tipo === "tienda" && e.estado === "aprobado");
  const personales = lista.filter((e) => e.tipo === "personal" && e.estado === "aprobado");
  const nuevos = personales.filter((e) => !e.visto);
  const esteEquipo = s.equipo.id;

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-[15px] text-muted">
        Las asesoras solo pueden ingresar desde los equipos autorizados de su sede. La administración y la contaduría entran desde cualquier equipo, y aquí queda el registro.
      </p>

      <Tarjeta>
        <TituloTarjeta titulo="Solicitudes" sub="Equipos desde los que una asesora intentó ingresar">
          <Pildora tono={pendientes.length ? "warn" : "ok"}>{pendientes.length}</Pildora>
        </TituloTarjeta>
        {pendientes.length === 0 && <span className="text-sm text-muted">No hay equipos esperando autorización.</span>}
        {pendientes.map((e) => (
          <div key={e.id} className="flex flex-col gap-3 rounded-2xl bg-chip p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-col">
                <span className="font-medium">{quien(e.solicitado_por)} · <span className="font-mono tracking-[0.12em]">{e.codigo}</span></span>
                <span className="text-xs text-muted">{e.navegador ?? "Navegador"} · {cuando(e.ultimo_uso ?? e.created_at)}</span>
              </span>
              {(permisos ?? []).some((p) => p.dispositivo_id === e.id) && <Pildora tono="ok">Con permiso hoy</Pildora>}
            </div>
            <FormAccion accion={aprobarEquipo} boton="Autorizar equipo" className="!gap-3">
              <input type="hidden" name="id" value={e.id} />
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
                <Campo etiqueta="Nombre del equipo" name="nombre" required maxLength={60} placeholder="Caja Sede Centro" />
                <Selector etiqueta="Sede" name="sede" defaultValue={e.sede_id ?? misSedes[0]?.id ?? ""}>
                  {misSedes.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </Selector>
              </div>
            </FormAccion>
            <div className="flex flex-wrap justify-end gap-2">
              <FormAccion accion={permitirHoy} boton={`Solo hoy para ${quien(e.solicitado_por).split(" ")[0]}`} variante="fantasma" className="!gap-2">
                <input type="hidden" name="id" value={e.id} />
              </FormAccion>
              <FormAccion accion={revocarEquipo} boton="Rechazar" variante="peligro" className="!gap-2">
                <input type="hidden" name="id" value={e.id} />
              </FormAccion>
            </div>
          </div>
        ))}
      </Tarjeta>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <Tarjeta delay={0.08}>
          <TituloTarjeta titulo="Equipos de la tienda" sub="Desde aquí ingresan las asesoras" />
          {tienda.length === 0 && <span className="text-sm text-muted">Aún no hay equipos autorizados.</span>}
          {tienda.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{e.nombre}{e.id === esteEquipo && <span className="ml-2 text-xs font-normal text-teal-ink">(este equipo)</span>}</span>
                <span className="text-xs text-muted">{sedeDe(e.sede_id)} · <span className="font-mono">{e.codigo}</span> · último uso {cuando(e.ultimo_uso)}{e.ultimo_usuario ? ` por ${quien(e.ultimo_usuario)}` : ""}</span>
              </span>
              <FormAccion accion={revocarEquipo} boton="Quitar acceso" variante="fantasma" className="!gap-1">
                <input type="hidden" name="id" value={e.id} />
              </FormAccion>
            </div>
          ))}
          {esteEquipo && !tienda.some((e) => e.id === esteEquipo) && (
            <details className="rounded-2xl bg-chip p-4">
              <summary className="cursor-pointer text-sm font-medium">Autorizar este equipo para la tienda</summary>
              <FormAccion accion={aprobarEquipo} boton="Autorizar este equipo" className="mt-3 !gap-3">
                <input type="hidden" name="id" value={esteEquipo} />
                <Campo etiqueta="Nombre del equipo" name="nombre" required maxLength={60} placeholder="Caja Sede Centro" />
                <Selector etiqueta="Sede" name="sede" defaultValue={s.perfil.sede_id ?? misSedes[0]?.id ?? ""}>
                  {misSedes.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </Selector>
              </FormAccion>
            </details>
          )}
        </Tarjeta>

        {esDueña && (
          <Tarjeta delay={0.14}>
            <TituloTarjeta titulo="Equipos personales" sub="Ingresos de administración y contaduría">
              {nuevos.length > 0 && <Pildora tono="warn">{nuevos.length} nuevo{nuevos.length === 1 ? "" : "s"}</Pildora>}
            </TituloTarjeta>
            {personales.length === 0 && <span className="text-sm text-muted">Sin registros todavía.</span>}
            {personales.slice(0, 12).map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">
                    {quien(e.ultimo_usuario ?? e.solicitado_por)}
                    {!e.visto && <span className="ml-2 align-middle"><Pildora tono="warn">Nuevo</Pildora></span>}
                    {e.id === esteEquipo && <span className="ml-2 text-xs font-normal text-teal-ink">(este equipo)</span>}
                  </span>
                  <span className="text-xs text-muted">{e.navegador ?? "Navegador"} · <span className="font-mono">{e.codigo}</span> · {cuando(e.ultimo_uso ?? e.created_at)}</span>
                </span>
              </div>
            ))}
            {nuevos.length > 0 && (
              <FormAccion accion={marcarVistos} boton="Marcar como vistos" variante="fantasma" className="!gap-1">
                <></>
              </FormAccion>
            )}
          </Tarjeta>
        )}

        {esDueña && (
          <Tarjeta delay={0.2}>
            <TituloTarjeta titulo="Horario de las asesoras" sub="Opcional: fuera de este horario no pueden ingresar" />
            <FormAccion accion={guardarHorario} boton="Guardar horario" className="!gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="Desde" name="desde" type="time" defaultValue={emp?.acceso_asesores_desde?.slice(0, 5) ?? ""} />
                <Campo etiqueta="Hasta" name="hasta" type="time" defaultValue={emp?.acceso_asesores_hasta?.slice(0, 5) ?? ""} />
              </div>
              <span className="text-xs text-muted">Deja ambas vacías para no limitar el horario.</span>
            </FormAccion>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
