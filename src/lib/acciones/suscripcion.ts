"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";

/** Cambia el plan sin cobro (bajada programada, demo o subida sin días por cobrar). */
export async function cambiarPlan(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") return { error: "Solo el superadministrador puede cambiar el plan." };
  const plan = String(form.get("plan") ?? "");
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("cambiar_plan", { p_plan: plan });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  redirect(`/ajustes/suscripcion?plan=${data === "programado" ? "programado" : "cambiado"}`);
}

/** Deshace una bajada programada. */
export async function cancelarCambioPlan(): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") return { error: "Solo el superadministrador puede cambiar el plan." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("cancelar_cambio_plan");
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: "Listo: sigues en tu plan actual." };
}
