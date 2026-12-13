import type { Metadata } from "next";
import Link from "next/link";
import { Icono, Intro, Pildora, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { fechaEnDias, hoyBogota } from "@/lib/formato";
import { ESTADO_TEXTO } from "@/lib/estado";
import { modulosDe, NOMBRE_ROL } from "@/lib/permisos";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inicio" };


function saludo() {
  const h = Number(new Intl.DateTimeFormat("es-CO", { hour: "numeric", hourCycle: "h23", timeZone: "America/Bogota" }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

export default async function Inicio() {
  const sesion = await exigirSesion();
  const supabase = await crearClienteServidor();
  const desde = `${hoyBogota()}T00:00:00-05:00`;
  const [{ data: sedes }, { data: equipo }, { data: ventasHoy }, { data: separes }, { data: metal }, { count: pedidosNuevos }, { data: taller }, { data: cumple }, { count: disenosNuevos }, { data: equiposAviso }] = await Promise.all([
    supabase.from("sedes").select("id, nombre, ciudad, activa").order("created_at"),
    supabase.from("perfiles").select("id, rol, sede_id, activo"),
    supabase.from("ventas").select("total, tipo, estado, sede_id").gte("created_at", desde).neq("estado", "anulada"),
    supabase.from("ventas").select("id, vence_el").eq("estado", "separe_activo").lte("vence_el", fechaEnDias(7)),
    supabase.from("precios_metal").select("clave, nombre, precio_gramo").order("orden"),
    supabase.from("pedidos_tienda").select("id", { count: "exact", head: true }).eq("estado", "nuevo"),
    supabase.from("ordenes_taller").select("estado, fecha_promesa").in("estado", ["recibida", "en_proceso", "lista"]),
    supabase.from("clientes").select("fecha_nacimiento").not("fecha_nacimiento", "is", null).limit(5000),
    supabase.from("disenos_tienda").select("id", { count: "exact", head: true }).eq("estado", "nuevo"),
    supabase.from("dispositivos").select("estado, visto").or("estado.eq.pendiente,visto.eq.false"),
  ]);
  const equiposPendientes = (equiposAviso ?? []).filter((e) => e.estado === "pendiente").length;
  const equiposNuevos = (equiposAviso ?? []).filter((e) => e.estado === "aprobado" && !e.visto).length;
  const cumpleHoy = (cumple ?? []).filter((c) => (c.fecha_nacimiento as string).slice(5) === hoyBogota().slice(5)).length;
  const tallerListas = (taller ?? []).filter((o) => o.estado === "lista").length;
  const tallerAtrasadas = (taller ?? []).filter((o) => o.estado !== "lista" && o.fecha_promesa && o.fecha_promesa < hoyBogota()).length;
  const contadoHoy = (ventasHoy ?? []).filter((v) => v.tipo === "contado");
  const vendidoHoy = contadoHoy.reduce((a, v) => a + v.total, 0);
  const hoy = hoyBogota();
  const vencidos = (separes ?? []).filter((x) => x.vence_el < hoy).length;
  const porVencer = (separes ?? []).length - vencidos;
  const activos = (equipo ?? []).filter((p) => p.activo);
  const nombre = sesion.perfil.nombre.split(" ")[0];
  const s = sesion.suscripcion;
  const accesos = modulosDe(sesion.perfil.rol).filter((m) => m.id !== "inicio");

  return (
    <div className="flex flex-col gap-5">
      <Intro
        acciones={
          <>
            <span className="flex h-[42px] items-center gap-2 rounded-full border border-ghost-border bg-ghost px-4">
              <span className="text-[13px] text-muted">{NOMBRE_ROL[sesion.perfil.rol]}</span>
              <span className="text-[13px] font-medium">{sesion.sede?.nombre ?? "Todas las sedes"}</span>
            </span>
          </>
        }
      >
        {saludo()}, {nombre}. Así va {sesion.empresa.nombre} hoy.
      </Intro>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
        <section className="inv animate-bi hv flex min-h-[170px] flex-col justify-between gap-2.5 rounded-3xl p-5" style={{ animationDelay: ".1s" }}>
          <span className="flex flex-col gap-0.5">
            <span className="text-base font-medium">Ventas de hoy</span>
            <span className="text-xs text-inv-muted">{contadoHoy.length} ventas de contado · {(ventasHoy ?? []).length - contadoHoy.length} separes nuevos</span>
          </span>
          <span className="text-[34px] font-light tracking-[-0.02em]">{formatoCOP(vendidoHoy)}</span>
        </section>
        <Tarjeta delay={0.16} className="hv justify-between">
          <TituloTarjeta titulo="Sedes" sub="Activas en el sistema" />
          <span className="text-[34px] font-light tracking-[-0.02em]">{(sedes ?? []).filter((x) => x.activa).length}</span>
        </Tarjeta>
        <Tarjeta delay={0.22} className="hv justify-between">
          <TituloTarjeta titulo="Equipo" sub="Personas activas" />
          <span className="text-[34px] font-light tracking-[-0.02em]">{activos.length}</span>
        </Tarjeta>
        {s && (
          <Tarjeta delay={0.28} className="hv justify-between">
            <TituloTarjeta titulo="Mensualidad" sub={`Plan ${s.plan_nombre}`}>
              <Pildora tono={ESTADO_TEXTO[s.estado].tono}>{ESTADO_TEXTO[s.estado].texto}</Pildora>
            </TituloTarjeta>
            <span className="text-sm text-muted">Pagada hasta el {formatoFecha(s.pagado_hasta)}</span>
          </Tarjeta>
        )}
      </div>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        <Tarjeta delay={0.32}>
          <TituloTarjeta titulo="Sedes" sub="Personas por sede" />
          {(sedes ?? []).map((sd) => (
            <div key={sd.id} className="flex items-center justify-between border-t border-line py-2.5">
              <span className="flex flex-col">
                <span className="font-medium">{sd.nombre}</span>
                <span className="text-xs text-muted">{sd.ciudad ?? "Ciudad por definir"}</span>
              </span>
              <span className="text-sm text-muted">{activos.filter((p) => p.sede_id === sd.id).length} personas</span>
            </div>
          ))}
        </Tarjeta>
        <Tarjeta delay={0.35}>
          <TituloTarjeta titulo="Pendientes" sub="Lo que necesita atención" />
          {(sesion.perfil.rol === "superadmin" || sesion.perfil.rol === "admin") && (
            <Link href="/ajustes/accesos" className="flex items-center justify-between border-t border-line py-2.5 text-text no-underline">
              <span>Equipos esperando autorización{sesion.perfil.rol === "superadmin" && equiposNuevos ? ` · ${equiposNuevos} ingreso${equiposNuevos === 1 ? "" : "s"} desde equipo nuevo` : ""}</span>
              <Pildora tono={equiposPendientes ? "warn" : "ok"}>{equiposPendientes}</Pildora>
            </Link>
          )}
          <Link href="/separe?f=vencidos" className="flex items-center justify-between border-t border-line py-2.5 text-text no-underline"><span>Separes vencidos</span><Pildora tono={vencidos ? "bad" : "ok"}>{vencidos}</Pildora></Link>
          <Link href="/separe?f=por_vencer" className="flex items-center justify-between border-t border-line py-2.5 text-text no-underline"><span>Separes que vencen esta semana</span><Pildora tono={porVencer ? "warn" : "ok"}>{porVencer}</Pildora></Link>
          {sesion.perfil.rol !== "contador" && (<>
            <Link href="/tienda" className="flex items-center justify-between border-t border-line py-2.5 text-text no-underline"><span>Pedidos nuevos de la tienda</span><Pildora tono={pedidosNuevos ? "warn" : "ok"}>{pedidosNuevos ?? 0}</Pildora></Link>
            <Link href="/tienda" className="flex items-center justify-between border-t border-line py-2.5 text-text no-underline"><span>Ideas nuevas de “Tu diseño”</span><Pildora tono={disenosNuevos ? "warn" : "ok"}>{disenosNuevos ?? 0}</Pildora></Link>
            <Link href="/taller?f=listas" className="flex items-center justify-between border-t border-line py-2.5 text-text no-underline"><span>Trabajos de taller listos para avisar</span><Pildora tono={tallerListas ? "warn" : "ok"}>{tallerListas}</Pildora></Link>
            <Link href="/taller?f=atrasadas" className="flex items-center justify-between border-t border-line py-2.5 text-text no-underline"><span>Trabajos de taller atrasados</span><Pildora tono={tallerAtrasadas ? "bad" : "ok"}>{tallerAtrasadas}</Pildora></Link>
            <Link href="/clientes" className="flex items-center justify-between border-t border-line py-2.5 text-text no-underline"><span>Clientes de cumpleaños hoy</span><Pildora tono={cumpleHoy ? "warn" : "ok"}>{cumpleHoy}</Pildora></Link>
          </>)}
          <TituloTarjeta titulo="Metal hoy" sub="Precio por gramo" />
          {(metal ?? []).map((m) => <div key={m.clave} className="flex justify-between border-t border-line py-2 text-sm"><span>{m.nombre}</span><span className="font-medium">{formatoCOP(m.precio_gramo)}/g</span></div>)}
        </Tarjeta>
        <Tarjeta delay={0.38}>
          <TituloTarjeta titulo="Accesos" sub="Lo que puedes usar con tu rol" />
          <div className="grid grid-cols-2 gap-2">
            {accesos.map((m) => (
              <Link key={m.id} href={m.ruta} className="flex items-center gap-2.5 rounded-2xl bg-chip px-3 py-2.5 text-sm text-text no-underline hover:bg-ghost">
                <Icono d={m.icono} size={15} className="text-teal-ink" />
                {m.etiqueta}
              </Link>
            ))}
          </div>
        </Tarjeta>
      </div>
    </div>
  );
}
