"use server";

import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { NO_EN_DEMO, exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { nuevoSecreto, urlOtpauth, verificarTotp } from "@/lib/totp";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";
import type { EstadoForm } from "@/lib/acciones/auth";

const vacio = (v: FormDataEntryValue | null) => (v ? String(v) : null) || null;

export async function aprobarEquipo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("aprobar_equipo", {
    p_dispositivo: String(form.get("id") ?? ""), p_nombre: String(form.get("nombre") ?? ""), p_sede: vacio(form.get("sede")),
  });
  if (error) return { error: error.message };
  revalidatePath("/ajustes/equipos");
  return { ok: "Equipo autorizado." };
}

export async function permitirHoy(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("permitir_equipo_hoy", { p_dispositivo: String(form.get("id") ?? "") });
  if (error) return { error: error.message };
  revalidatePath("/ajustes/equipos");
  return { ok: "Listo: puede usar ese equipo hasta las 11:59 p. m. de hoy." };
}

export async function revocarEquipo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("revocar_equipo", { p_dispositivo: String(form.get("id") ?? "") });
  if (error) return { error: error.message };
  revalidatePath("/ajustes/equipos");
  return { ok: "Se quitó el acceso a ese equipo." };
}

export async function marcarVistos(): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  await supabase.rpc("marcar_equipos_vistos");
  revalidatePath("/ajustes/equipos");
  return { ok: "Avisos marcados como vistos." };
}

export async function guardarHorario(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("guardar_horario_asesores", { p_desde: vacio(form.get("desde")), p_hasta: vacio(form.get("hasta")) });
  if (error) return { error: error.message };
  revalidatePath("/ajustes/equipos");
  return { ok: form.get("desde") ? "Horario guardado." : "Sin restricción de horario." };
}

// ---------------- App autenticadora ----------------
export type EstadoApp = { error?: string; ok?: string; qr?: string; secreto?: string } | undefined;

/** Genera el código QR para vincular Google o Microsoft Authenticator. */
export async function prepararAutenticador(): Promise<EstadoApp> {
  const s = await exigirSesion();
  const secreto = nuevoSecreto();
  const admin = crearClienteAdmin();
  const { error } = await admin.from("autenticadores").upsert({ user_id: s.userId, secreto, activo: false, ultimo_paso: 0, activado_at: null });
  if (error) return { error: "No se pudo preparar. Intenta de nuevo." };
  const qr = await QRCode.toDataURL(urlOtpauth(secreto, s.email, NOMBRE_PLATAFORMA), { margin: 1, width: 220 });
  return { qr, secreto: secreto.replace(/(.{4})/g, "$1 ").trim() };
}

/** Confirma con el primer código que la app quedó vinculada. */
export async function activarAutenticador(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  const codigo = String(form.get("codigo") ?? "").replace(/\D/g, "");
  const admin = crearClienteAdmin();
  const { data: aut } = await admin.from("autenticadores").select("secreto").eq("user_id", s.userId).maybeSingle();
  const paso = aut ? verificarTotp(aut.secreto, codigo) : null;
  if (paso === null) return { error: "El código no coincide. Revisa que la hora del celular esté bien y escribe el código actual." };
  await admin.from("autenticadores").update({ activo: true, ultimo_paso: paso, activado_at: new Date().toISOString() }).eq("user_id", s.userId);
  revalidatePath("/seguridad");
  return { ok: "¡Listo! Ya puedes ingresar con el código de tu app." };
}

export async function quitarAutenticador(): Promise<EstadoForm> {
  const s = await exigirSesion();
  await crearClienteAdmin().from("autenticadores").delete().eq("user_id", s.userId);
  revalidatePath("/seguridad");
  return { ok: "Se desvinculó la app autenticadora." };
}

// ---------------- Foto del carné ----------------
export async function subirMiFoto(form: FormData): Promise<{ error?: string; foto?: string }> {
  const s = await exigirSesion();
  if (s.esInvitadoDemo) return { error: NO_EN_DEMO };
  const archivo = form.get("foto");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige una foto." };
  if (archivo.size > 2 * 1024 * 1024) return { error: "La foto pesa más de 2 MB." };
  if (!["image/webp", "image/jpeg", "image/png"].includes(archivo.type)) return { error: "Formato no admitido." };
  const db = crearClienteAdmin();
  const ruta = `${s.empresa.id}/${s.userId}/${Date.now()}.${archivo.type.split("/")[1]}`;
  const { error } = await db.storage.from("fotos").upload(ruta, archivo, { contentType: archivo.type, cacheControl: "31536000" });
  if (error) return { error: `No se pudo subir: ${error.message}` };
  const foto = db.storage.from("fotos").getPublicUrl(ruta).data.publicUrl;
  // borra la anterior
  const marca = "/object/public/fotos/";
  if (s.perfil.foto?.includes(marca)) await db.storage.from("fotos").remove([s.perfil.foto.slice(s.perfil.foto.indexOf(marca) + marca.length)]);
  await db.from("perfiles").update({ foto }).eq("id", s.userId);
  revalidatePath("/", "layout");
  return { foto };
}
