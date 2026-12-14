"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { NO_EN_DEMO, exigirSesion } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";
import { cargarTienda, llavesWompi } from "@/lib/tienda";
import { referenciaPedido, urlCheckout } from "@/lib/wompi";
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
  forma_pago: z.enum(["whatsapp", "en_linea"]).default("whatsapp"),
  sitio_web: z.string().max(0, "Solicitud no válida"),   // trampa para robots: debe llegar vacío
});
export type DatosPedido = z.input<typeof esquemaPedido>;

async function origenPublico() {
  const fijo = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (fijo) return fijo.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

export async function enviarPedido(d: DatosPedido): Promise<{ error?: string; numero?: string; total?: number; pago?: string }> {
  const r = esquemaPedido.safeParse(d);
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { slug, items, forma_pago, ...resto } = r.data;
  const datos: Partial<typeof resto> = { ...resto };
  delete datos.sitio_web;
  if (resto.entrega === "envio" && resto.direccion.length < 5) return { error: "Escribe la dirección de envío." };

  let llaves: Awaited<ReturnType<typeof llavesWompi>> = null;
  if (forma_pago === "en_linea") {
    const t = await cargarTienda(slug);
    llaves = t?.pagoEnLinea ? await llavesWompi(t.id) : null;
    if (!llaves) return { error: "El pago en línea no está disponible. Envía el pedido y coordinamos el pago por WhatsApp." };
  }
  const db = crearClienteAdmin();
  const { data, error } = await db.rpc("crear_pedido_tienda", { p_slug: slug, p_items: items, p_datos: datos });
  if (error) return { error: limpiar(error.message) };
  const pedido = data as { id: string; numero: string; total: number };
  if (!llaves) return { numero: pedido.numero, total: pedido.total };

  await db.from("pedidos_tienda").update({ forma_pago: "en_linea", pago_estado: "pendiente" }).eq("id", pedido.id);
  try {
    const pago = urlCheckout({
      referencia: referenciaPedido(pedido.id),
      montoCentavos: pedido.total * 100,
      redireccion: `${await origenPublico()}/t/${slug}/pedido/${pedido.id}`,
      email: resto.email || undefined, nombre: resto.nombre, telefono: resto.telefono.replace(/\D/g, ""),
      llaves: { publica: llaves.llave_publica, integridad: llaves.secreto_integridad },
    });
    return { numero: pedido.numero, total: pedido.total, pago };
  } catch {
    return { numero: pedido.numero, total: pedido.total };
  }
}

// ---------- Tu diseño (público) ----------
const esquemaDiseno = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  nombre: z.string().trim().min(3, "Escribe tu nombre").max(120),
  telefono: z.string().trim().min(7, "Escribe tu celular").max(20),
  email: z.union([z.literal(""), z.string().trim().email("Correo no válido")]),
  pieza: z.string().trim().min(2, "Elige qué pieza quieres").max(40),
  material: z.string().trim().max(40),
  piedra: z.string().trim().max(60),
  ocasion: z.string().trim().max(60),
  presupuesto: z.string().trim().max(60),
  fecha_deseada: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  talla: z.string().trim().max(20),
  descripcion: z.string().trim().min(10, "Cuéntanos un poco más de tu idea").max(1500),
  sitio_web: z.string().max(0, "Solicitud no válida"),
});

export async function enviarDiseno(form: FormData): Promise<{ error?: string; numero?: string }> {
  const campos = Object.fromEntries([...esquemaDiseno.keyof().options].map((k) => [k, String(form.get(k) ?? "")]));
  const r = esquemaDiseno.safeParse(campos);
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { slug, ...resto } = r.data;
  const datos: Partial<typeof resto> = { ...resto };
  delete datos.sitio_web;
  const t = await cargarTienda(slug);
  if (!t) return { error: "Tienda no disponible." };

  const archivos = form.getAll("imagen").filter((f): f is File => f instanceof File && f.size > 0);
  if (archivos.length > 4) return { error: "Máximo 4 imágenes." };
  for (const f of archivos) {
    if (f.size > 3 * 1024 * 1024) return { error: "Cada imagen debe pesar menos de 3 MB." };
    if (!["image/webp", "image/jpeg", "image/png"].includes(f.type)) return { error: "Sube imágenes JPG, PNG o WebP." };
  }
  const db = crearClienteAdmin();
  const rutas: string[] = [];
  for (const f of archivos) {
    const ruta = `${t.id}/${randomUUID()}.${f.type.split("/")[1]}`;
    const { error } = await db.storage.from("disenos").upload(ruta, f, { contentType: f.type });
    if (error) {
      if (rutas.length) await db.storage.from("disenos").remove(rutas);
      return { error: "No pudimos subir la imagen. Intenta de nuevo o envíala por WhatsApp." };
    }
    rutas.push(ruta);
  }
  const { data, error } = await db.rpc("crear_diseno_tienda", { p_slug: slug, p_datos: datos, p_imagenes: rutas });
  if (error) {
    if (rutas.length) await db.storage.from("disenos").remove(rutas);
    return { error: limpiar(error.message) };
  }
  return { numero: (data as { numero: string }).numero };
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

export async function cambiarEstadoDiseno(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("cambiar_estado_diseno", { p_diseno: String(form.get("diseno_id")), p_estado: String(form.get("estado")) });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/tienda");
  return { ok: "Solicitud actualizada." };
}

/** Llaves Wompi de la joyería para cobrar en la tienda. Los secretos en blanco se conservan. */
export async function guardarPagosTienda(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") return { error: "Solo el superadministrador configura los pagos." };
  if (s.esInvitadoDemo) return { error: NO_EN_DEMO };
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const v = (k: string) => String(form.get(k) ?? "").trim();
  const publica = v("llave_publica"), integridad = v("secreto_integridad"), eventos = v("secreto_eventos");
  const activar = form.get("tienda_pago_en_linea") === "on";
  if (publica && !/^pub_(test|prod)_\w{8,}$/.test(publica)) return { error: "La llave pública empieza por pub_test_ o pub_prod_." };
  if (integridad && !/^(test|prod)_integrity_\w{8,}$/.test(integridad)) return { error: "El secreto de integridad empieza por test_integrity_ o prod_integrity_." };
  if (eventos && !/^(test|prod)_events_\w{8,}$/.test(eventos)) return { error: "El secreto de eventos empieza por test_events_ o prod_events_." };

  const db = crearClienteAdmin();
  const actual = await llavesWompi(s.empresa.id);
  const nuevas = {
    llave_publica: publica || actual?.llave_publica || "",
    secreto_integridad: integridad || actual?.secreto_integridad || "",
    secreto_eventos: eventos || actual?.secreto_eventos || "",
  };
  const completas = Boolean(nuevas.llave_publica && nuevas.secreto_integridad && nuevas.secreto_eventos);
  if ((publica || integridad || eventos) && !completas) return { error: "Escribe las tres llaves de Wompi." };
  if (activar && !completas) return { error: "Para cobrar en línea faltan llaves de Wompi." };
  const modo = (x: string) => (x.includes("prod") ? "prod" : "test");
  if (completas && new Set([modo(nuevas.llave_publica), modo(nuevas.secreto_integridad), modo(nuevas.secreto_eventos)]).size > 1) {
    return { error: "Las tres llaves deben ser del mismo ambiente (todas de pruebas o todas de producción)." };
  }
  if (completas && (publica || integridad || eventos)) {
    const { error } = await db.from("credenciales_wompi").upsert({ empresa_id: s.empresa.id, ...nuevas, updated_at: new Date().toISOString() });
    if (error) return { error: limpiar(error.message) };
  }
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("empresas").update({ tienda_pago_en_linea: activar }).eq("id", s.empresa.id);
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/tienda");
  return { ok: activar ? "Pago en línea activo." : "Llaves guardadas. El pago en línea está apagado." };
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
    if (s.esInvitadoDemo) return { error: NO_EN_DEMO };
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
