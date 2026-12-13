import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Encabezado } from "@/components/encabezado";
import { Lampara } from "@/components/lampara-tema";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Equipo no autorizado" };

const hora = (t: string | null) => (t ? t.slice(0, 5) : "");

export default async function Equipo() {
  const s = await obtenerSesion();
  if (!s) redirect("/login");
  if (s.equipo.estado === "sin_llave") redirect("/api/equipo");
  if (s.equipo.estado === "ok") redirect("/inicio");
  const supabase = await crearClienteServidor();
  const { data: emp } = await supabase.from("empresas").select("acceso_asesores_desde, acceso_asesores_hasta").maybeSingle();

  const textos: Record<string, { titulo: string; texto: string }> = {
    pendiente: {
      titulo: "Este equipo aún no está autorizado",
      texto: "Por seguridad, solo puedes usar el sistema desde los equipos de la tienda. Pide a la administración que autorice este equipo en Ajustes › Accesos, o que te dé permiso solo por hoy.",
    },
    revocado: {
      titulo: "Este equipo ya no tiene acceso",
      texto: "La administración le quitó el acceso a este equipo. Usa el equipo de tu sede o pide que lo vuelvan a autorizar.",
    },
    fuera_de_horario: {
      titulo: "Fuera del horario de la tienda",
      texto: `Puedes ingresar entre las ${hora(emp?.acceso_asesores_desde ?? null)} y las ${hora(emp?.acceso_asesores_hasta ?? null)}.`,
    },
  };
  const t = textos[s.equipo.estado] ?? textos.pendiente;

  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado titulo="Acceso" acciones={<Lampara />} />
      <div className="vidrio animate-bi relative mx-auto mt-[-44px] flex max-w-[560px] flex-col items-center gap-5 rounded-[40px] border border-borde bg-panel px-[clamp(18px,3vw,32px)] pb-8 pt-[76px] text-center shadow-suave max-md:mt-3.5 max-md:pt-8">
        <span className="candado" aria-hidden>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4M12 15v2" />
          </svg>
        </span>
        <div className="flex flex-col gap-2">
          <h2 className="m-0 text-xl font-medium">{t.titulo}</h2>
          <p className="m-0 text-[15px] text-muted">Hola, {s.perfil.nombre.split(" ")[0]}. {t.texto}</p>
        </div>
        {s.equipo.codigo && s.equipo.estado === "pendiente" && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs uppercase tracking-[0.12em] text-muted">Código de este equipo</span>
            <span className="codigo-equipo">{s.equipo.codigo}</span>
            <span className="text-xs text-muted">Díctaselo a la administración para que lo reconozca.</span>
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <a href="/acceso" className="inline-flex h-[42px] items-center rounded-full bg-teal px-[18px] text-sm font-medium text-white no-underline">Ya me autorizaron</a>
          <a href="/salir" className="inline-flex h-[42px] items-center rounded-full border border-ghost-border bg-ghost px-[18px] text-sm text-text no-underline hover:bg-chip">Cerrar sesión</a>
        </div>
      </div>
    </div>
  );
}
