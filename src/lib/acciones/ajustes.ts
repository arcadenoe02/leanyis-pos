"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { NO_EN_DEMO, exigirSesion } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";

const SOLO_LECTURA = "El sistema está en solo lectura hasta que se pague la mensualidad.";

async function exigirSuperadmin() {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") throw new Error("Solo el superadministrador puede hacer esto.");
  return s;
}

const texto = (max = 120) => z.string().trim().max(max).transform((v) => v || null).nullable();

// ---------------- Empresa ----------------
const esquemaEmpresa = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre de la empresa").max(120),
  nit: texto(30),
  telefono: texto(30),
  whatsapp: texto(30),
  email_facturacion: z.union([z.literal(""), z.string().email("Correo no válido")]).transform((v) => v || null),
  jornada_semanal_horas: z.coerce.number().min(1).max(60),
});

export async function guardarEmpresa(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSuperadmin();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const r = esquemaEmpresa.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("empresas").update(r.data).eq("id", s.empresa.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: "Datos de la empresa guardados." };
}

// ---------------- Sedes ----------------
const esquemaSede = z.object({
  id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  nombre: z.string().trim().min(2, "Escribe el nombre de la sede").max(80),
  direccion: texto(160),
  ciudad: texto(80),
  telefono: texto(30),
  whatsapp: texto(30),
});

export async function guardarSede(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSuperadmin();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const r = esquemaSede.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { id, ...datos } = r.data;
  const supabase = await crearClienteServidor();
  const { error } = id
    ? await supabase.from("sedes").update(datos).eq("id", id)
    : await supabase.from("sedes").insert({ ...datos, empresa_id: s.empresa.id });
  if (error) return { error: error.message.includes("unique") ? "Ya existe una sede con ese nombre." : error.message };
  revalidatePath("/ajustes/sedes");
  return { ok: id ? "Sede actualizada." : "Sede creada." };
}

export async function alternarSede(id: string, activa: boolean) {
  const s = await exigirSuperadmin();
  if (!s.puedeEscribir) return;
  const supabase = await crearClienteServidor();
  await supabase.from("sedes").update({ activa }).eq("id", id);
  revalidatePath("/ajustes/sedes");
}

// ---------------- Equipo ----------------
const ROLES = ["superadmin", "admin", "asesor", "contador"] as const;
const esquemaUsuario = z.object({
  nombre: z.string().trim().min(3, "Escribe el nombre completo").max(120),
  email: z.string().trim().toLowerCase().email("Correo no válido"),
  documento: texto(20),
  telefono: texto(30),
  rol: z.enum(ROLES),
  sede_id: z.string().uuid().or(z.literal("").transform(() => null)),
});

/** Crea el acceso y el perfil. Devuelve una contraseña temporal para entregar a la persona. */
export async function crearUsuario(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSuperadmin();
  if (s.esInvitadoDemo) return { error: NO_EN_DEMO };
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const r = esquemaUsuario.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { email, ...perfil } = r.data;
  if (perfil.rol === "asesor" && !perfil.sede_id) return { error: "Un asesor debe tener una sede asignada." };

  const clave = randomBytes(9).toString("base64url");
  const admin = crearClienteAdmin();
  const { data: creado, error: errAuth } = await admin.auth.admin.createUser({ email, password: clave, email_confirm: true });
  if (errAuth || !creado.user) {
    return { error: errAuth?.message.includes("already") ? "Ya existe un usuario con ese correo." : (errAuth?.message ?? "No se pudo crear el usuario.") };
  }
  // El perfil se inserta con la sesión del superadmin: RLS y los triggers validan rol, sede y límites del plan.
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("perfiles").insert({ id: creado.user.id, empresa_id: s.empresa.id, ...perfil });
  if (error) {
    await admin.auth.admin.deleteUser(creado.user.id);
    return { error: error.message };
  }
  revalidatePath("/ajustes/equipo");
  return { ok: `Listo. Entrega a ${perfil.nombre} su correo y esta contraseña temporal:`, clave };
}

const esquemaCambio = z.object({
  id: z.string().uuid(),
  rol: z.enum(ROLES),
  sede_id: z.string().uuid().or(z.literal("").transform(() => null)),
  activo: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export async function actualizarUsuario(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSuperadmin();
  if (s.esInvitadoDemo) return { error: NO_EN_DEMO };
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const r = esquemaCambio.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { id, ...cambios } = r.data;
  if (cambios.rol === "asesor" && !cambios.sede_id) return { error: "Un asesor debe tener una sede asignada." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("perfiles").update(cambios).eq("id", id);
  if (error) return { error: error.message };
  await supabase.from("auditoria").insert({ empresa_id: s.empresa.id, usuario_id: s.userId, accion: "cambio_usuario", detalle: { id, ...cambios } });
  revalidatePath("/ajustes/equipo");
  return { ok: "Cambios guardados." };
}
