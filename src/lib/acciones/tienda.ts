"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";

const limpiar = (m: string) => m.replace(/^.*?ERROR:\s*/, "");
const SOLO_LECTURA = "El sistema está en solo lectura hasta que se pague la mensualidad.";

// ---------- Público (sin sesión) ----------
const esquemaPedido = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  items: z.array(z.object({ producto_id: z.string().uuid(), cantidad: z.number().int().min(1).max(5) })).min(1).max(10),
  nombre: z.string().trim().min(3, "Escribe tu nombre").max(120),
  telefono: z.string().trim().min(7, "Escribe tu celular").max(20),
  email: z.union([z.literal(""), z.string().trim().email("Correo no válido")]),
  ciudad: z.string().trim().max(80),
  entrega: z.enum(["recoger", "envio"]),
  sede_id: z.string().max(40),
  direccion: z.string().trim().max(200),
  notas: z.string().trim().max(500),
  sitio_web: z.string().max(0, "Solicitud no válida"),   // trampa para robots: debe llegar vacío
});
export type DatosPedido = z.input<typeof esquemaPedido>;

export async function enviarPedido(d: DatosPedido): Promise<{ error?: string; numero?: string; total?: number }> {
  const r = esquemaPedido.safeParse(d);
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { slug, items, ...resto } = r.data;
  const datos: Partial<typeof resto> = { ...resto };
  delete datos.sitio_web;
  if (resto.entrega === "envio" && resto.direccion.length < 5) return { error: "Escribe la dirección de envío." };
  const db = crearClienteAdmin();
  const { data, error } = await db.rpc("crear_pedido_tienda", { p_slug: slug, p_items: items, p_datos: datos });
  if (error) return { error: limpiar(error.message) };
  return data as { numero: string; total: number };
}

// ---------- Panel de la joyería ----------
export async function guardarTienda(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") return { error: "Solo el superadministrador configura la tienda." };
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const t = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max) || null;
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("empresas").update({
    tienda_activa: form.get("tienda_activa") === "on",
    tienda_mostrar_precios: form.get("tienda_mostrar_precios") === "on",
    tienda_mensaje: t("tienda_mensaje", 200), tienda_envios: t("tienda_envios", 400),
  }).eq("id", s.empresa.id);
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/tienda");
  return { ok: "Tienda guardada." };
}

export async function cambiarEstadoPedido(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("cambiar_estado_pedido", {
    p_pedido: String(form.get("pedido_id")), p_estado: String(form.get("estado")), p_venta: String(form.get("venta_numero") ?? ""),
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/tienda");
  return { ok: "Pedido actualizado." };
}

// ---------- Fotos de piezas (Supabase Storage, bucket público "piezas") ----------
async function piezaDeMiEmpresa(productoId: string) {
  const s = await exigirSesion();
  if (!["superadmin", "admin"].includes(s.perfil.rol)) throw new Error("Solo la administración cambia fotos.");
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("productos").select("id, empresa_id, fotos").eq("id", productoId).maybeSingle();
  if (!data) throw new Error("Pieza no encontrada.");
  return { s, p: data as { id: string; empresa_id: string; fotos: string[] } };
}

export async function subirFoto(form: FormData): Promise<{ error?: string; fotos?: string[] }> {
  try {
    const { s, p } = await piezaDeMiEmpresa(String(form.get("producto_id")));
    if (!s.puedeEscribir) return { error: SOLO_LECTURA };
    const archivo = form.get("foto");
    if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige una foto." };
    if (archivo.size > 3 * 1024 * 1024) return { error: "La foto pesa más de 3 MB." };
    if (!["image/webp", "image/jpeg", "image/png"].includes(archivo.type)) return { error: "Formato no admitido." };
    if ((p.fotos ?? []).length >= 6) return { error: "Máximo 6 fotos por pieza." };
    const db = crearClienteAdmin();
    const ruta = `${p.empresa_id}/${p.id}/${randomUUID()}.${archivo.type.split("/")[1]}`;
    const { error } = await db.storage.from("piezas").upload(ruta, archivo, { contentType: archivo.type, cacheControl: "31536000" });
    if (error) return { error: `No se pudo subir: ${error.message}` };
    const url = db.storage.from("piezas").getPublicUrl(ruta).data.publicUrl;
    const fotos = [...(p.fotos ?? []), url];
    await db.from("productos").update({ fotos }).eq("id", p.id);
    revalidatePath(`/inventario/${p.id}`);
    return { fotos };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function quitarFoto(productoId: string, url: string): Promise<{ error?: string; fotos?: string[] }> {
  try {
    const { s, p } = await piezaDeMiEmpresa(productoId);
    if (!s.puedeEscribir) return { error: SOLO_LECTURA };
    if (!(p.fotos ?? []).includes(url)) return { error: "Esa foto no es de esta pieza." };
    const db = crearClienteAdmin();
    const marca = "/object/public/piezas/";
    const i = url.indexOf(marca);
    if (i >= 0) await db.storage.from("piezas").remove([url.slice(i + marca.length)]);
    const fotos = (p.fotos ?? []).filter((f) => f !== url);
    await db.from("productos").update({ fotos }).eq("id", p.id);
    revalidatePath(`/inventario/${p.id}`);
    return { fotos };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
