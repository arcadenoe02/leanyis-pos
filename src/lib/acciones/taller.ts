"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";
import { METODOS, TIPOS_TALLER } from "@/lib/formato";

const SOLO_LECTURA = "El sistema está en solo lectura hasta que se pague la mensualidad.";
const limpiar = (m: string) => m.replace(/^.*?ERROR:\s*/, "");
const metodo = z.enum(Object.keys(METODOS) as [keyof typeof METODOS, ...(keyof typeof METODOS)[]]);
const plata = z.coerce.number().int().min(0).default(0);

const esquemaOrden = z.object({
  sede_id: z.string().uuid(),
  cliente_id: z.string().uuid({ message: "Elige el cliente" }),
  tipo: z.enum(Object.keys(TIPOS_TALLER) as [keyof typeof TIPOS_TALLER, ...(keyof typeof TIPOS_TALLER)[]]),
  pieza: z.string().trim().min(3, "Describe la pieza que deja el cliente").max(200),
  trabajo: z.string().trim().min(3, "Describe el trabajo").max(500),
  peso_gramos: z.number().min(0).max(10000).nullable(),
  precio: plata,
  costo: plata,
  tecnico: z.string().trim().max(80).nullable(),
  fecha_promesa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  notas: z.string().trim().max(500).nullable(),
  anticipo: plata,
  metodo: metodo.default("efectivo"),
  referencia: z.string().trim().max(60).nullable(),
});
export type DatosOrden = z.input<typeof esquemaOrden>;

export async function crearOrden(d: DatosOrden): Promise<{ error?: string; id?: string; numero?: string }> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const r = esquemaOrden.safeParse(d);
  if (!r.success) return { error: r.error.issues[0]?.message };
  const o = r.data;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("crear_orden_taller", {
    p_sede: o.sede_id, p_cliente: o.cliente_id, p_tipo: o.tipo, p_pieza: o.pieza, p_trabajo: o.trabajo, p_peso: o.peso_gramos,
    p_precio: o.precio, p_costo: o.costo, p_tecnico: o.tecnico, p_fecha_promesa: o.fecha_promesa, p_notas: o.notas,
    p_anticipo: o.anticipo, p_metodo: o.metodo, p_referencia: o.referencia,
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/taller");
  return data as { id: string; numero: string };
}

export async function cobrarOrden(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const m = metodo.safeParse(form.get("metodo"));
  if (!m.success) return { error: "Elige el medio de pago." };
  const id = String(form.get("orden_id"));
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("cobrar_orden", {
    p_orden: id, p_metodo: m.data, p_monto: Math.round(Number(form.get("monto")) || 0),
    p_recibido: Math.round(Number(form.get("recibido")) || 0) || null, p_referencia: String(form.get("referencia") ?? "") || null,
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath(`/taller/${id}`);
  const r = data as { saldo: number; cambio: number };
  const cambio = r.cambio > 0 ? ` Cambio: $${r.cambio.toLocaleString("es-CO")}.` : "";
  return { ok: (r.saldo === 0 ? "Pago completo. Ya puedes entregar la pieza." : `Pago registrado. Saldo: $${r.saldo.toLocaleString("es-CO")}.`) + cambio };
}

export async function avanzarOrden(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const id = String(form.get("orden_id"));
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("avanzar_orden", {
    p_orden: id, p_estado: String(form.get("estado")), p_motivo: String(form.get("motivo") ?? "") || null,
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/taller", "layout");
  return { ok: "Estado actualizado." };
}

export async function actualizarOrden(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const id = String(form.get("orden_id"));
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("actualizar_orden", {
    p_orden: id, p_precio: Math.round(Number(form.get("precio")) || 0), p_costo: Math.round(Number(form.get("costo")) || 0),
    p_tecnico: String(form.get("tecnico") ?? ""), p_fecha_promesa: String(form.get("fecha_promesa") ?? "") || null,
    p_notas: String(form.get("notas") ?? ""),
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath(`/taller/${id}`);
  return { ok: "Orden actualizada." };
}
