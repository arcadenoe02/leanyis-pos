"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";

const SOLO_LECTURA = "El sistema está en solo lectura hasta que se pague la mensualidad.";
const opt = (max = 120) => z.string().trim().max(max).transform((v) => v || null);
const num = z.union([z.literal(""), z.coerce.number().min(0)]).transform((v) => (v === "" ? null : v));
const entero = z.union([z.literal(""), z.coerce.number().int().min(0)]).transform((v) => (v === "" ? null : v));

async function exigirAdmin() {
  const s = await exigirSesion();
  if (!["superadmin", "admin"].includes(s.perfil.rol)) throw new Error("No autorizado");
  return s;
}

const esquemaProducto = z.object({
  id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  codigo: z.string().trim().toUpperCase().regex(/^([A-Z0-9-]{3,30})?$/, "El código solo admite letras, números y guiones (3 a 30)"),
  nombre: z.string().trim().min(2, "Escribe el nombre de la pieza").max(120),
  descripcion: opt(500),
  material: z.enum(["oro", "plata", "esmeralda", "laminado", "otro"]),
  tipo: opt(40),
  kilataje: opt(20),
  peso_gramos: num,
  piedra: opt(80),
  quilates: num,
  certificado: opt(60),
  garantia_meses: z.coerce.number().int().min(0).max(120),
  costo: entero,
  precio: z.coerce.number().int().min(0, "Precio no válido"),
  stock_minimo: z.coerce.number().int().min(0).max(999),
  publicado_tienda: z.literal("on").optional().transform((v) => v === "on"),
  stock_inicial: entero,
  sede_inicial: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
});

export async function guardarProducto(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirAdmin();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const r = esquemaProducto.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { id, stock_inicial, sede_inicial, ...d } = r.data;
  const supabase = await crearClienteServidor();

  let codigo = d.codigo;
  if (!codigo) {
    const { data, error } = await supabase.rpc("sugerir_codigo", { p_tipo: d.tipo ?? d.material });
    if (error) return { error: error.message };
    codigo = data as string;
  }
  const datos = { ...d, codigo, updated_at: new Date().toISOString() };
  let productoId = id;
  if (id) {
    const { error } = await supabase.from("productos").update(datos).eq("id", id);
    if (error) return { error: error.message.includes("unique") ? "Ya existe una pieza con ese código." : error.message };
  } else {
    const { data, error } = await supabase.from("productos").insert({ ...datos, empresa_id: s.empresa.id }).select("id").single();
    if (error) return { error: error.message.includes("unique") ? "Ya existe una pieza con ese código." : error.message };
    productoId = data.id;
    if (stock_inicial && sede_inicial) {
      const { error: e2 } = await supabase.rpc("mover_inventario", { p_producto: productoId, p_sede: sede_inicial, p_cantidad: stock_inicial, p_tipo: "entrada", p_nota: "Stock inicial" });
      if (e2) return { error: e2.message };
    }
  }
  revalidatePath("/inventario");
  if (!id) redirect(`/inventario/${productoId}?creado=1`);
  return { ok: "Pieza guardada." };
}

const esquemaMovimiento = z.object({
  producto_id: z.string().uuid(),
  tipo: z.enum(["entrada", "ajuste", "traslado"]),
  sede_id: z.string().uuid(),
  destino_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  cantidad: z.coerce.number().int().refine((v) => v !== 0, "La cantidad no puede ser cero"),
  nota: opt(200),
});

export async function moverInventario(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirAdmin();
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const r = esquemaMovimiento.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const d = r.data;
  const supabase = await crearClienteServidor();
  const { error } = d.tipo === "traslado"
    ? await supabase.rpc("trasladar", { p_producto: d.producto_id, p_origen: d.sede_id, p_destino: d.destino_id ?? "", p_cantidad: d.cantidad, p_nota: d.nota })
    : await supabase.rpc("mover_inventario", { p_producto: d.producto_id, p_sede: d.sede_id, p_cantidad: d.cantidad, p_tipo: d.tipo, p_nota: d.nota });
  if (error) return { error: error.message.includes("check") || error.message.includes("suficientes") ? "No hay unidades suficientes en esa sede." : error.message };
  revalidatePath(`/inventario/${d.producto_id}`);
  return { ok: d.tipo === "traslado" ? "Traslado registrado." : "Movimiento registrado." };
}

export async function guardarPreciosMetal(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") return { error: "Solo la superadministradora fija los precios." };
  if (!s.puedeEscribir) return { error: SOLO_LECTURA };
  const supabase = await crearClienteServidor();
  const filas = [...form.entries()]
    .filter(([k]) => k.startsWith("precio_"))
    .map(([k, v]) => ({ clave: k.slice(7), precio_gramo: Math.max(0, Math.round(Number(v) || 0)) }));
  for (const f of filas) {
    const { error } = await supabase.from("precios_metal").update({ precio_gramo: f.precio_gramo, updated_at: new Date().toISOString() })
      .eq("empresa_id", s.empresa.id).eq("clave", f.clave);
    if (error) return { error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: "Precios del día actualizados." };
}

export async function alternarProducto(id: string, activo: boolean) {
  const s = await exigirAdmin();
  if (!s.puedeEscribir) return;
  const supabase = await crearClienteServidor();
  await supabase.from("productos").update({ activo }).eq("id", id);
  revalidatePath("/inventario", "layout");
}
