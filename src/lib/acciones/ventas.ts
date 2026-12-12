"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { emitirDocumentoVenta } from "@/lib/dian/emitir";
import { z } from "zod";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";

const METODOS = ["efectivo", "tarjeta_debito", "tarjeta_credito", "nequi", "daviplata", "bre_b", "pse", "transferencia", "addi", "sistecredito", "otro", "puntos"] as const;

/** Traduce los errores de la base de datos a mensajes claros. */
const limpiar = (m: string) => m.replace(/^.*?ERROR:\s*/, "");

export async function cambiarSede(id: string) {
  await exigirSesion();
  (await cookies()).set("sede", id, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

// ---------- Clientes ----------
const esquemaCliente = z.object({
  nombre: z.string().trim().min(3, "Escribe el nombre del cliente").max(120),
  tipo_documento: z.enum(["CC", "CE", "NIT", "PAS", "TI", "PPT"]).default("CC"),
  documento: z.string().trim().max(20).transform((v) => v || null),
  telefono: z.string().trim().max(20).transform((v) => v || null),
  email: z.union([z.literal(""), z.string().trim().email("Correo no válido")]).transform((v) => v || null),
  acepta_mensajes: z.boolean().default(true),
});

export type ClienteCorto = { id: string; nombre: string; documento: string | null; telefono: string | null; puntos?: number };

export async function crearCliente(datos: z.input<typeof esquemaCliente>): Promise<{ error?: string; cliente?: ClienteCorto }> {
  const s = await exigirSesion();
  const r = esquemaCliente.safeParse(datos);
  if (!r.success) return { error: r.error.issues[0]?.message };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("clientes").insert({ ...r.data, empresa_id: s.empresa.id })
    .select("id, nombre, documento, telefono, puntos").single();
  if (error) return { error: error.message.includes("unique") ? "Ya existe un cliente con ese documento." : limpiar(error.message) };
  return { cliente: data };
}

export async function buscarClientes(q: string): Promise<ClienteCorto[]> {
  await exigirSesion();
  const t = q.trim().replace(/[%,()]/g, "");
  if (t.length < 2) return [];
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("clientes").select("id, nombre, documento, telefono, puntos")
    .or(`nombre.ilike.%${t}%,documento.ilike.${t}%,telefono.ilike.%${t}%`).order("nombre").limit(8);
  return data ?? [];
}

// ---------- Venta ----------
const esquemaVenta = z.object({
  sede_id: z.string().uuid(),
  tipo: z.enum(["contado", "separe"]),
  cliente_id: z.string().uuid().nullable(),
  notas: z.string().max(300).nullable(),
  items: z.array(z.object({ producto_id: z.string().uuid(), cantidad: z.number().int().positive(), descuento: z.number().int().min(0) })).min(1),
  pagos: z.array(z.object({ metodo: z.enum(METODOS), monto: z.number().int().positive(), recibido: z.number().int().nullable(), referencia: z.string().max(60).nullable() })),
});
export type DatosVenta = z.infer<typeof esquemaVenta>;

export async function registrarVenta(datos: DatosVenta): Promise<{ error?: string; id?: string; numero?: string; cambio?: number }> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: "El sistema está en solo lectura hasta que se pague la mensualidad." };
  const r = esquemaVenta.safeParse(datos);
  if (!r.success) return { error: r.error.issues[0]?.message };
  const d = r.data;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("registrar_venta", {
    p_sede: d.sede_id, p_tipo: d.tipo, p_cliente: d.cliente_id, p_items: d.items, p_pagos: d.pagos, p_notas: d.notas,
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/vender");
  revalidatePath("/inventario");
  const v = data as { id: string; numero: string; cambio: number };
  // Documento electrónico DIAN después de responder (no frena la caja)
  if (d.tipo === "contado") after(() => emitirDocumentoVenta(v.id, { soloAutomatico: true }).then(() => undefined));
  return { id: v.id, numero: v.numero, cambio: v.cambio };
}

// ---------- Caja ----------
export async function abrirCaja(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const sede = String(form.get("sede_id") ?? "");
  const base = Math.max(0, Math.round(Number(form.get("base")) || 0));
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("abrir_caja", { p_sede: sede, p_base: base });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/", "layout");
  return { ok: "Caja abierta." };
}

export async function cerrarCaja(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("cerrar_caja", {
    p_caja: String(form.get("caja_id")), p_contado: Math.round(Number(form.get("contado")) || 0), p_notas: String(form.get("notas") ?? "") || null,
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/", "layout");
  redirect(`/caja?cierre=${data as number}`);
}

// ---------- Separe ----------
export async function registrarAbono(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: "El sistema está en solo lectura hasta que se pague la mensualidad." };
  const metodo = z.enum(METODOS).safeParse(form.get("metodo"));
  if (!metodo.success) return { error: "Elige el medio de pago." };
  const monto = Math.round(Number(form.get("monto")) || 0);
  const recibido = Math.round(Number(form.get("recibido")) || 0) || null;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("registrar_abono", {
    p_venta: String(form.get("venta_id")), p_metodo: metodo.data, p_monto: monto, p_recibido: recibido,
    p_referencia: String(form.get("referencia") ?? "") || null,
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/separe", "layout");
  const r = data as { saldo: number; completado: boolean; cambio: number };
  if (r.completado) after(() => emitirDocumentoVenta(String(form.get("venta_id")), { soloAutomatico: true }).then(() => undefined));
  const cambio = r.cambio > 0 ? ` Cambio: $${r.cambio.toLocaleString("es-CO")}.` : "";
  return { ok: (r.completado ? "¡Separe pagado por completo! Ya puedes entregar la pieza." : `Abono registrado. Saldo: $${r.saldo.toLocaleString("es-CO")}.`) + cambio };
}

export async function marcarEntregado(id: string) {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  await supabase.rpc("marcar_entregado", { p_venta: id });
  revalidatePath("/separe", "layout");
}

export async function anularVenta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("anular_venta", { p_venta: String(form.get("venta_id")), p_motivo: String(form.get("motivo") ?? "") });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/", "layout");
  return { ok: "Listo. Las piezas volvieron al inventario." };
}

// ---------- Documento electrónico DIAN ----------
export async function emitirDocumento(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!["superadmin", "admin", "contador"].includes(s.perfil.rol)) return { error: "No autorizado." };
  const id = String(form.get("venta_id") ?? "");
  const supabase = await crearClienteServidor();
  // RLS: solo encuentra ventas de la empresa del usuario
  const { data: v } = await supabase.from("ventas").select("id").eq("id", id).maybeSingle();
  if (!v) return { error: "Venta no encontrada." };
  const r = await emitirDocumentoVenta(id);
  revalidatePath("/caja");
  return r.estado === "aceptado" ? { ok: r.mensaje } : r.estado === "validando" ? { ok: r.mensaje } : { error: r.mensaje };
}
