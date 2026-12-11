import type { Metadata } from "next";
import Link from "next/link";
import { Icono, Intro, Pildora, Tarjeta, TituloTarjeta, formatoFecha } from "@/components/ui";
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
  const [{ data: sedes }, { data: equipo }] = await Promise.all([
    supabase.from("sedes").select("id, nombre, ciudad, activa").order("created_at"),
    supabase.from("perfiles").select("id, rol, sede_id, activo"),
  ]);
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
            <span className="text-xs text-inv-muted">Se activan en la fase 2</span>
          </span>
          <span className="text-[34px] font-light tracking-[-0.02em]">$0</span>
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
