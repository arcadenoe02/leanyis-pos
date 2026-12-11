import "server-only";
import { cookies } from "next/headers";
import type { Sesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export type SedeCorta = { id: string; nombre: string };

/**
 * Sede en la que trabaja el usuario ahora.
 * Quien tiene sede fija usa esa; quien ve todas (superadmin, admin general) la elige con un selector (cookie).
 */
export async function sedeActiva(s: Sesion): Promise<{ actual: SedeCorta | null; opciones: SedeCorta[]; fija: boolean }> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("sedes").select("id, nombre").eq("activa", true).order("created_at");
  const opciones = (data ?? []) as SedeCorta[];
  if (s.perfil.sede_id) {
    return { actual: opciones.find((o) => o.id === s.perfil.sede_id) ?? s.sede, opciones, fija: true };
  }
  const elegida = (await cookies()).get("sede")?.value;
  return { actual: opciones.find((o) => o.id === elegida) ?? opciones[0] ?? null, opciones, fija: false };
}
