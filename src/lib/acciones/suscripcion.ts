"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { NO_EN_DEMO, exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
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

/** La superadministradora reporta un pago hecho a la llave de la plataforma. */
export async function reportarPago(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") return { error: "Solo el superadministrador reporta pagos." };
  if (s.esInvitadoDemo) return { error: NO_EN_DEMO };
  const [tipo, meses, plan] = String(form.get("opcion") ?? "mensualidad:1:").split(":");
  const referencia = String(form.get("referencia") ?? "").trim();
  const archivo = form.get("comprobante");
  let ruta: string | null = null;
  if (archivo instanceof File && archivo.size > 0) {
    if (archivo.size > 4 * 1024 * 1024) return { error: "El comprobante pesa más de 4 MB." };
    const tipos: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };
    if (!tipos[archivo.type]) return { error: "Sube una foto o un PDF del comprobante." };
    ruta = `${s.empresa.id}/${randomUUID()}.${tipos[archivo.type]}`;
    const { error } = await crearClienteAdmin().storage.from("comprobantes").upload(ruta, archivo, { contentType: archivo.type });
    if (error) return { error: `No se pudo subir el comprobante: ${error.message}` };
  }
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("reportar_pago", {
    p_tipo: tipo, p_meses: Number(meses) || 1, p_plan: plan || null, p_referencia: referencia, p_comprobante: ruta,
  });
  if (error) return { error: error.message };
  revalidatePath("/ajustes/suscripcion");
  return { ok: "¡Gracias! Recibimos tu reporte. Lo revisamos y tu mensualidad se actualiza apenas lo aprobemos." };
}
