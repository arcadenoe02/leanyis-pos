"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esPlataformaAdmin } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";

async function exigirPlataforma() {
  if (!(await esPlataformaAdmin())) throw new Error("No autorizado");
}

const esquemaPago = z.object({
  empresa_id: z.string().uuid(),
  meses: z.coerce.number().int().min(1).max(24),
  monto: z.coerce.number().int().min(0),
  proveedor: z.enum(["manual", "cortesia"]),
});

export async function registrarPagoManual(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const r = esquemaPago.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const supabase = await crearClienteServidor(); // la función valida que seas dueño de la plataforma
  const { data, error } = await supabase.rpc("registrar_pago_suscripcion", {
    p_empresa: r.data.empresa_id, p_monto: r.data.monto, p_meses: r.data.meses, p_proveedor: r.data.proveedor,
    p_referencia: `${r.data.proveedor}:${Date.now()}`,
  });
  if (error) return { error: error.message };
  revalidatePath("/plataforma");
  return { ok: `Pago registrado. Pagada hasta ${data}.` };
}

const esquemaAjuste = z.object({
  empresa_id: z.string().uuid(),
  dias_extra: z.coerce.number().int().min(-60).max(120),
  suspendida: z.enum(["si", "no"]).transform((v) => v === "si"),
  nota: z.string().trim().max(300).transform((v) => v || null),
});

export async function ajustarSuscripcion(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const r = esquemaAjuste.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("ajustar_suscripcion", {
    p_empresa: r.data.empresa_id, p_dias_extra: r.data.dias_extra, p_suspendida: r.data.suspendida, p_nota: r.data.nota,
  });
  if (error) return { error: error.message };
  revalidatePath("/plataforma");
  return { ok: "Suscripción actualizada." };
}

const esquemaEmpresa = z.object({
  nombre: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,40}$/, "El identificador solo admite minúsculas, números y guiones"),
  plan_id: z.string().min(1),
  dias_prueba: z.coerce.number().int().min(0).max(90),
  sede: z.string().trim().min(2, "Escribe el nombre de la primera sede"),
  admin_nombre: z.string().trim().min(3, "Escribe el nombre de la superadministradora"),
  admin_email: z.string().trim().toLowerCase().email("Correo no válido"),
  precio_mensual_personalizado: z.preprocess((v) => (v === "" || v === undefined ? null : v), z.coerce.number().int().min(0).nullable()),
});

/** Da de alta una joyería nueva: empresa, suscripción, primera sede y su superadministrador. */
export async function crearEmpresa(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const r = esquemaEmpresa.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const d = r.data;
  const admin = crearClienteAdmin();

  const { data: emp, error: e1 } = await admin.from("empresas").insert({ nombre: d.nombre, slug: d.slug }).select("id").single();
  if (e1 || !emp) return { error: e1?.message.includes("unique") ? "Ese identificador ya existe." : e1?.message };

  const hasta = new Date(Date.now() + d.dias_prueba * 86400000).toISOString().slice(0, 10);
  const { error: e2 } = await admin.from("suscripciones").insert({ empresa_id: emp.id, plan_id: d.plan_id, pagado_hasta: hasta, precio_mensual_personalizado: d.precio_mensual_personalizado });
  const { data: sede, error: e3 } = await admin.from("sedes").insert({ empresa_id: emp.id, nombre: d.sede }).select("id").single();
  const clave = randomBytes(9).toString("base64url");
  const { data: u, error: e4 } = await admin.auth.admin.createUser({ email: d.admin_email, password: clave, email_confirm: true });
  const e5 = u?.user
    ? (await admin.from("perfiles").insert({ id: u.user.id, empresa_id: emp.id, sede_id: null, nombre: d.admin_nombre, rol: "superadmin" })).error
    : null;
  const err = e2 ?? e3 ?? e4 ?? e5;
  if (err || !sede) {
    if (u?.user) await admin.auth.admin.deleteUser(u.user.id);
    await admin.from("empresas").delete().eq("id", emp.id);
    return { error: err?.message ?? "No se pudo crear la empresa." };
  }
  revalidatePath("/plataforma");
  return { ok: `${d.nombre} creada. Acceso de ${d.admin_nombre}: ${d.admin_email} con la contraseña temporal`, clave };
}

const vacioANull = (v: unknown) => (v === "" || v === undefined ? null : v);

const esquemaPlan = z.object({
  id: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,30}$/, "El código del plan solo admite minúsculas, números y guiones"),
  nombre: z.string().trim().min(2, "Escribe el nombre del plan").max(60),
  precio_mensual: z.coerce.number().int().min(0),
  precio_anual: z.preprocess(vacioANull, z.coerce.number().int().min(0).nullable()),
  max_sedes: z.coerce.number().int().min(1).max(100),
  max_usuarios: z.coerce.number().int().min(1).max(1000),
  activo: z.enum(["si", "no"]).transform((v) => v === "si"),
  tienda_en_linea: z.enum(["si", "no"]).transform((v) => v === "si"),
  destacado: z.enum(["si", "no"]).transform((v) => v === "si"),
  descripcion: z.string().trim().max(200).transform((v) => v || null),
  caracteristicas: z.string().max(1000).transform((v) => v.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8)),
});

/** Crea o edita un plan de la mensualidad. */
export async function guardarPlan(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const r = esquemaPlan.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const supabase = await crearClienteServidor(); // RLS: solo el dueño de la plataforma gestiona planes
  const { error } = await supabase.from("planes").upsert(r.data, { onConflict: "id" });
  if (error) return { error: error.message };
  revalidatePath("/plataforma");
  return { ok: `Plan "${r.data.nombre}" guardado.` };
}

const esquemaPlanCliente = z.object({
  empresa_id: z.string().uuid(),
  plan_id: z.string().min(1),
  precio_mensual_personalizado: z.preprocess(vacioANull, z.coerce.number().int().min(0).nullable()),
});

/** Cambia el plan de un cliente y, si se indica, su precio mensual propio. */
export async function cambiarPlanCliente(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const r = esquemaPlanCliente.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("suscripciones")
    .update({ plan_id: r.data.plan_id, precio_mensual_personalizado: r.data.precio_mensual_personalizado })
    .eq("empresa_id", r.data.empresa_id);
  if (error) return { error: error.message };
  revalidatePath("/plataforma");
  return { ok: r.data.precio_mensual_personalizado === null ? "Plan actualizado (precio del plan)." : "Plan y precio propio actualizados." };
}

const esquemaAcceso = z.object({
  perfil_id: z.string().uuid(),
  nombre: z.string().trim().min(3, "Escribe el nombre").max(120),
  email: z.string().trim().toLowerCase().email("Correo no válido"),
  nueva_clave: z.enum(["si", "no"]).optional().transform((v) => v === "si"),
});

/** Corrige el nombre y el correo de la superadministradora de un cliente; opcionalmente le da una contraseña temporal nueva. */
export async function actualizarAccesoCliente(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const r = esquemaAcceso.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const d = r.data;
  const admin = crearClienteAdmin();
  const { data: perfil } = await admin.from("perfiles").select("id, empresa_id, rol").eq("id", d.perfil_id).maybeSingle();
  if (!perfil || perfil.rol !== "superadmin") return { error: "Ese acceso no es de una superadministradora." };

  const clave = d.nueva_clave ? randomBytes(9).toString("base64url") : undefined;
  const { error: e1 } = await admin.auth.admin.updateUserById(d.perfil_id, { email: d.email, email_confirm: true, ...(clave ? { password: clave } : {}) });
  if (e1) return { error: e1.message.toLowerCase().includes("already") ? "Ya existe otro usuario con ese correo." : e1.message };
  const { error: e2 } = await admin.from("perfiles").update({ nombre: d.nombre }).eq("id", d.perfil_id);
  if (e2) return { error: e2.message };
  await admin.from("auditoria").insert({ empresa_id: perfil.empresa_id, accion: "plataforma_cambio_acceso", detalle: { perfil: d.perfil_id, email: d.email, nueva_clave: Boolean(clave) } });
  revalidatePath("/plataforma");
  return clave
    ? { ok: `Acceso actualizado. Entrega a ${d.nombre} su correo ${d.email} y esta contraseña temporal:`, clave }
    : { ok: `Acceso actualizado: ${d.nombre} entra con ${d.email}.` };
}

// ---------------- Facturación electrónica DIAN (por cliente) ----------------
const opcional = z.string().trim().max(120).transform((v) => v || null);
const entero = z.union([z.literal(""), z.coerce.number().int().positive()]).transform((v) => (v === "" ? null : v));
const fecha = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).transform((v) => v || null);
const esquemaDian = z.object({
  empresa_id: z.string().uuid(),
  activo: z.preprocess((v) => v === "on", z.boolean()),
  envio_automatico: z.preprocess((v) => v === "on", z.boolean()),
  ambiente: z.enum(["pruebas", "produccion"]),
  api_url: z.string().trim().url("URL de la API no válida").refine((u) => u.startsWith("https://") || u.startsWith("http://localhost"), "La URL debe ser https"),
  resolucion_numero: opcional,
  prefijo: z.string().trim().max(10).transform((v) => v.toUpperCase() || null),
  numero_desde: entero,
  numero_hasta: entero,
  siguiente_numero: entero,
  vigente_desde: fecha,
  vigente_hasta: fecha,
  terminal: z.string().trim().min(1).max(30).default("CAJA-1"),
  token: z.string().trim().max(4000),
});

export async function guardarConfigDian(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const r = esquemaDian.safeParse({ ...Object.fromEntries(form), activo: form.get("activo"), envio_automatico: form.get("envio_automatico") });
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { token, ...cfg } = r.data;
  if (cfg.activo && (!cfg.resolucion_numero || !cfg.siguiente_numero)) return { error: "Para activar, escribe la resolución y el siguiente número." };
  const admin = crearClienteAdmin();
  if (token) {
    const { error } = await admin.from("credenciales_dian").upsert({ empresa_id: cfg.empresa_id, token, updated_at: new Date().toISOString() });
    if (error) return { error: error.message };
  } else if (cfg.activo) {
    const { data } = await admin.from("credenciales_dian").select("empresa_id").eq("empresa_id", cfg.empresa_id).maybeSingle();
    if (!data) return { error: "Pega la llave (token) de MATIAS para activar." };
  }
  const supabase = await crearClienteServidor(); // la política exige ser dueño de la plataforma
  const { error } = await supabase.from("config_dian").upsert({ ...cfg, updated_at: new Date().toISOString() });
  if (error) return { error: error.message };
  revalidatePath("/plataforma");
  return { ok: cfg.activo ? `Facturación electrónica activa en modo ${cfg.ambiente}.` : "Configuración guardada (inactiva)." };
}

// ---------------- Cobro con llave Bre-B ----------------
export async function guardarCobroLlave(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const llave = String(form.get("llave_breb") ?? "").trim().slice(0, 80) || null;
  const titular = String(form.get("titular") ?? "").trim().slice(0, 80) || null;
  const instrucciones = String(form.get("instrucciones") ?? "").trim().slice(0, 300) || null;
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("config_plataforma").update({ llave_breb: llave, titular, instrucciones, updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) return { error: error.message };
  revalidatePath("/plataforma");
  return { ok: llave ? "Llave guardada. Las joyerías ya la ven en Mensualidad." : "Se quitó la llave." };
}

export async function aprobarReportePago(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("aprobar_reporte_pago", { p_id: String(form.get("id") ?? "") });
  if (error) return { error: error.message };
  revalidatePath("/plataforma");
  return { ok: "Pago aprobado: la mensualidad quedó al día." };
}

export async function rechazarReportePago(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirPlataforma();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("rechazar_reporte_pago", { p_id: String(form.get("id") ?? ""), p_nota: String(form.get("nota") ?? "") });
  if (error) return { error: error.message };
  revalidatePath("/plataforma");
  return { ok: "Pago rechazado. La joyería verá el motivo." };
}
