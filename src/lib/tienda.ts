import "server-only";
import { cache } from "react";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { MATERIALES, type Material } from "@/lib/formato";

/**
 * Datos de la tienda pública. Usa la llave de servicio con filtros explícitos
 * (empresa por slug, solo piezas activas y publicadas): el visitante no tiene sesión.
 */
export type Tienda = {
  id: string; nombre: string; slug: string; whatsapp: string | null; mensaje: string | null; envios: string | null; mostrarPrecios: boolean;
  sedes: { id: string; nombre: string; direccion: string | null; ciudad: string | null; whatsapp: string | null }[];
};
export type PiezaTienda = {
  id: string; codigo: string; nombre: string; descripcion: string | null; material: Material; tipo: string | null; kilataje: string | null;
  peso_gramos: number | null; piedra: string | null; quilates: number | null; certificado: string | null; garantia_meses: number;
  precio: number; fotos: string[]; disponible: number;
};

export const cargarTienda = cache(async (slug: string): Promise<Tienda | null> => {
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return null;
  const db = crearClienteAdmin();
  const { data: e } = await db.from("empresas")
    .select("id, nombre, slug, whatsapp, tienda_activa, tienda_mensaje, tienda_envios, tienda_mostrar_precios, sedes(id, nombre, direccion, ciudad, whatsapp, activa)")
    .eq("slug", slug).maybeSingle();
  if (!e?.tienda_activa) return null;
  const { data: estado } = await db.rpc("estado_de_suscripcion", { p_empresa: e.id });
  if (estado === "solo_lectura" || estado === "suspendida") return null;
  const sedes = ((e.sedes ?? []) as { id: string; nombre: string; direccion: string | null; ciudad: string | null; whatsapp: string | null; activa: boolean }[])
    .filter((s) => s.activa).map((s) => ({ id: s.id, nombre: s.nombre, direccion: s.direccion, ciudad: s.ciudad, whatsapp: s.whatsapp }));
  return {
    id: e.id, nombre: e.nombre, slug: e.slug, mensaje: e.tienda_mensaje, envios: e.tienda_envios, mostrarPrecios: e.tienda_mostrar_precios,
    whatsapp: e.whatsapp ?? sedes.find((s) => s.whatsapp)?.whatsapp ?? null, sedes,
  };
});

const CAMPOS = "id, codigo, nombre, descripcion, material, tipo, kilataje, peso_gramos, piedra, quilates, certificado, garantia_meses, precio, fotos, stock(cantidad)";
type FilaPieza = Omit<PiezaTienda, "disponible"> & { stock: { cantidad: number }[] };
const aPieza = ({ stock, ...p }: FilaPieza): PiezaTienda => ({ ...p, fotos: p.fotos ?? [], disponible: stock.reduce((a, s) => a + s.cantidad, 0) });

export async function piezasDeTienda(empresaId: string): Promise<PiezaTienda[]> {
  const db = crearClienteAdmin();
  const { data } = await db.from("productos").select(CAMPOS)
    .eq("empresa_id", empresaId).eq("activo", true).eq("publicado_tienda", true).order("created_at", { ascending: false }).limit(500);
  return ((data ?? []) as unknown as FilaPieza[]).map(aPieza).sort((a, b) => Number(b.disponible > 0) - Number(a.disponible > 0));
}

export async function piezaDeTienda(empresaId: string, codigo: string): Promise<PiezaTienda | null> {
  const db = crearClienteAdmin();
  const { data } = await db.from("productos").select(CAMPOS)
    .eq("empresa_id", empresaId).eq("codigo", codigo.toUpperCase()).eq("activo", true).eq("publicado_tienda", true).maybeSingle();
  return data ? aPieza(data as unknown as FilaPieza) : null;
}

export const detallePieza = (p: PiezaTienda) =>
  [MATERIALES[p.material], p.kilataje, p.peso_gramos ? `${String(p.peso_gramos).replace(".", ",")} g` : null, p.piedra].filter(Boolean).join(" · ");
