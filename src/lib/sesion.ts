import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";
import { hashLlave, llaveEquipo, navegadorActual } from "@/lib/equipo";
import { ESTADOS_ESCRITURA, puedeVer, type EstadoSuscripcion, type Rol } from "@/lib/permisos";

export type Suscripcion = {
  estado: EstadoSuscripcion;
  pagado_hasta: string;
  dias_restantes: number;
  fin_gracia: string;
  plan_id: string;
  plan_nombre: string;
  precio_mensual: number;
  plan_siguiente: string | null;
  plan_siguiente_nombre: string | null;
  es_demo: boolean;
};

export type Sesion = {
  userId: string;
  email: string;
  perfil: { id: string; nombre: string; rol: Rol; sede_id: string | null; empresa_id: string; foto: string | null };
  empresa: { id: string; nombre: string; slug: string; jornada_semanal_horas: number; es_demo: boolean };
  /** Invitado a la demo (cliente que la está probando con un enlace) */
  esInvitadoDemo: boolean;
  sede: { id: string; nombre: string } | null;
  suscripcion: Suscripcion | null;
  puedeEscribir: boolean;
  esPlataforma: boolean;
  /** Estado de este equipo: ok | pendiente | revocado | fuera_de_horario | sin_llave */
  equipo: { estado: string; codigo: string | null; id: string | null };
};

/** Datos de la sesión actual (una vez por petición). Null si no hay perfil. */
export const obtenerSesion = cache(async (): Promise<Sesion | null> => {
  const supabase = await crearClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: perfil }, { data: plataforma }] = await Promise.all([
    supabase.from("perfiles").select("id, nombre, rol, sede_id, empresa_id, activo, foto, empresas(id, nombre, slug, jornada_semanal_horas, es_demo), sedes(id, nombre)").eq("id", user.id).maybeSingle(),
    supabase.from("plataforma_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!perfil || !perfil.activo) return null;
  const { data: sus } = await supabase.rpc("mi_suscripcion").maybeSingle<Suscripcion>();
  // superadmin y contador ven el detalle; los demás solo necesitan saber si se puede escribir
  const { data: estado } = await supabase.rpc("estado_de_suscripcion", { p_empresa: perfil.empresa_id });
  const estadoFinal = (sus?.estado ?? estado ?? "solo_lectura") as EstadoSuscripcion;

  // Equipo desde el que entra (en la demo no se controla: ni el dueño ni los invitados)
  const enDemo = !!(perfil.empresas as unknown as { es_demo?: boolean } | null)?.es_demo;
  let equipo: Sesion["equipo"] = { estado: "ok", codigo: null, id: null };
  if (!plataforma && !enDemo) {
    const llave = await llaveEquipo();
    if (!llave) {
      equipo = { estado: perfil.rol === "asesor" ? "sin_llave" : "ok", codigo: null, id: null };
    } else {
      const { data: eq } = await supabase.rpc("verificar_equipo", { p_token_hash: hashLlave(llave), p_navegador: await navegadorActual() })
        .maybeSingle<{ estado: string; codigo: string; dispositivo_id: string }>();
      equipo = { estado: eq?.estado ?? (perfil.rol === "asesor" ? "pendiente" : "ok"), codigo: eq?.codigo ?? null, id: eq?.dispositivo_id ?? null };
    }
  }

  const empresa = perfil.empresas as unknown as Sesion["empresa"];
  const sede = perfil.sedes as unknown as Sesion["sede"];
  return {
    userId: user.id,
    email: user.email ?? "",
    perfil: { id: perfil.id, nombre: perfil.nombre, rol: perfil.rol as Rol, sede_id: perfil.sede_id, empresa_id: perfil.empresa_id, foto: perfil.foto ?? null },
    empresa,
    sede,
    suscripcion: sus ? { ...sus, estado: estadoFinal } : null,
    puedeEscribir: ESTADOS_ESCRITURA.includes(estadoFinal),
    esPlataforma: !!plataforma,
    esInvitadoDemo: enDemo && !plataforma,
    equipo,
  };
});

export async function exigirSesion() {
  const s = await obtenerSesion();
  if (!s) redirect("/salir?e=perfil");
  if (s.equipo.estado === "sin_llave") redirect("/api/equipo");
  if (s.equipo.estado !== "ok") redirect("/acceso");
  return s;
}

export async function exigirModulo(modulo: string) {
  const s = await exigirSesion();
  if (!puedeVer(s.perfil.rol, modulo)) redirect("/inicio");
  return s;
}

export async function esPlataformaAdmin() {
  const supabase = await crearClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase.from("plataforma_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return !!data;
}

/** En la demo, los invitados no pueden hacer cosas que salgan del sistema (correos, llaves, archivos). */
export const NO_EN_DEMO = "Esto no está disponible en la demo. En tu cuenta real sí funciona.";
