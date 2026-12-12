"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";

const SOLO_LECTURA = "El sistema está en solo lectura hasta que se pague la mensualidad.";
const limpiar = (m: string) => m.replace(/^.*?ERROR:\s*/, "");
const texto = (max: number) => z.string().trim().max(max).transform((v) => v || null);

const esquema = z.object({
  id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  nombre: z.string().trim().min(3, "Escribe el nombre del cliente").max(120),
  tipo_documento: z.enum(["CC", "CE", "NIT", "PAS", "TI", "PPT"]).default("CC"),
  documento: texto(20),
  telefono: texto(20),
  email: z.union([z.literal(""), z.string().trim().email("Correo no válido")]).transform((v) => v || null),
  ciudad: texto(80),
  direccion: texto(160),
  fecha_nacimiento: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).transform((v) => v || null),
  talla_anillo: texto(10),
  notas: texto(500),
  acepta_mensajes: z.preprocess((v) => v === "on" || v === true, z.boolean()),
});

/** Crea o edita un cliente. Al crear, abre su ficha. */
export async function guardarCliente(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  if (s.perfil.rol === "contador") return { error: "El contador solo puede consultar clientes." };
  const r = esquema.safeParse({ ...Object.fromEntries(form), acepta_mensajes: form.get("acepta_mensajes") });
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { id, ...datos } = r.data;
  const supabase = await crearClienteServidor();
  if (id) {
    const { error } = await supabase.from("clientes").update(datos).eq("id", id);
    if (error) return { error: error.message.includes("unique") ? "Ya existe un cliente con ese documento." : limpiar(error.message) };
    revalidatePath(`/clientes/${id}`);
    return { ok: "Datos del cliente guardados." };
  }
  const { data, error } = await supabase.from("clientes").insert({ ...datos, empresa_id: s.empresa.id }).select("id").single();
  if (error) return { error: error.message.includes("unique") ? "Ya existe un cliente con ese documento." : limpiar(error.message) };
  revalidatePath("/clientes");
  redirect(`/clientes/${data.id}`);
}

export async function ajustarPuntos(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const id = String(form.get("cliente_id") ?? "");
  const puntos = Math.round(Number(form.get("puntos")) || 0);
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("ajustar_puntos", { p_cliente: id, p_puntos: puntos, p_nota: String(form.get("nota") ?? "") });
  if (error) return { error: limpiar(error.message) };
  revalidatePath(`/clientes/${id}`);
  return { ok: `Listo. Ahora tiene ${(data as number).toLocaleString("es-CO")} puntos.` };
}

const esquemaFidelizacion = z.object({
  fidelizacion_activa: z.preprocess((v) => v === "on", z.boolean()),
  puntos_cada: z.coerce.number().int().min(100, "Mínimo $100 por punto").max(10000000),
  valor_punto: z.coerce.number().int().min(1).max(100000),
  nivel_oro: z.coerce.number().int().min(1),
  nivel_esmeralda: z.coerce.number().int().min(1),
}).refine((d) => d.nivel_esmeralda > d.nivel_oro, { message: "El nivel Esmeralda debe pedir más compras que el nivel Oro." });

export async function guardarFidelizacion(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") return { error: "Solo el superadministrador configura la fidelización." };
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const r = esquemaFidelizacion.safeParse({ ...Object.fromEntries(form), fidelizacion_activa: form.get("fidelizacion_activa") });
  if (!r.success) return { error: r.error.issues[0]?.message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("empresas").update(r.data).eq("id", s.empresa.id);
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/", "layout");
  return { ok: "Programa de fidelización guardado." };
}
