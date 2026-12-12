import "server-only";
import { cache } from "react";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { MATERIALES, type Material } from "@/lib/formato";

/**
 * Datos de la tienda pública. Usa la llave de servicio con filtros explícitos
 * (empresa por slug, solo piezas activas y publicadas): el visitante no tiene sesión.
 */
export type Tienda = {
  id: string; nombre: string; slug: string; whatsapp: string | null; mensaje: string | null; envios: string | null; mostrarPrecios: boolean; pagoEnLinea: boolean;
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
    .select("id, nombre, slug, whatsapp, tienda_activa, tienda_mensaje, tienda_envios, tienda_mostrar_precios, tienda_pago_en_linea, sedes(id, nombre, direccion, ciudad, whatsapp, activa)")
    .eq("slug", slug).maybeSingle();
  if (!e?.tienda_activa) return null;
  const { data: estado } = await db.rpc("estado_de_suscripcion", { p_empresa: e.id });
  if (estado === "solo_lectura" || estado === "suspendida") return null;
  const sedes = ((e.sedes ?? []) as { id: string; nombre: string; direccion: string | null; ciudad: string | null; whatsapp: string | null; activa: boolean }[])
    .filter((s) => s.activa).map((s) => ({ id: s.id, nombre: s.nombre, direccion: s.direccion, ciudad: s.ciudad, whatsapp: s.whatsapp }));
  return {
    id: e.id, nombre: e.nombre, slug: e.slug, mensaje: e.tienda_mensaje, envios: e.tienda_envios, mostrarPrecios: e.tienda_mostrar_precios, pagoEnLinea: e.tienda_pago_en_linea,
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

// ---------- Salón 3D: estantes por tipo de joya ----------
export type Estante = { slug: string; nombre: string; frase: string; tipos: string[] };
export const ESTANTES: Estante[] = [
  { slug: "anillos", nombre: "Anillos", frase: "Solitarios, cócteles y diarios", tipos: ["anillo"] },
  { slug: "argollas", nombre: "Argollas", frase: "Para el sí más importante", tipos: ["argolla"] },
  { slug: "cadenas", nombre: "Cadenas y collares", frase: "Tejidos que se sienten", tipos: ["cadena", "collar"] },
  { slug: "dijes", nombre: "Dijes", frase: "Pequeños símbolos", tipos: ["dije"] },
  { slug: "aretes", nombre: "Aretes y topos", frase: "Luz junto al rostro", tipos: ["aretes", "topos", "arete", "topo"] },
  { slug: "pulseras", nombre: "Pulseras", frase: "Eslabones y esclavas", tipos: ["pulsera", "tobillera", "esclava"] },
  { slug: "esmeraldas", nombre: "Esmeraldas sueltas", frase: "Gemas colombianas para montar", tipos: ["esmeralda suelta", "gema suelta", "piedra"] },
  { slug: "relojes", nombre: "Relojes", frase: "El tiempo, en joya", tipos: ["reloj"] },
  { slug: "otros", nombre: "Más piezas", frase: "Hallazgos de la casa", tipos: [] },
];
const norm = (s: string | null) => (s ?? "").trim().toLowerCase();
export function estanteDe(p: Pick<PiezaTienda, "tipo">): Estante {
  const t = norm(p.tipo);
  return ESTANTES.find((e) => e.tipos.includes(t)) ?? ESTANTES[ESTANTES.length - 1];
}
/** Estantes con piezas, en el orden del salón. */
export function agruparPorEstante(piezas: PiezaTienda[]) {
  const m = new Map<string, PiezaTienda[]>();
  for (const p of piezas) { const e = estanteDe(p).slug; m.set(e, [...(m.get(e) ?? []), p]); }
  return ESTANTES.filter((e) => m.has(e.slug)).map((e) => ({ estante: e, piezas: m.get(e.slug)! }));
}

/** Llaves Wompi de la joyería (solo servidor). */
export async function llavesWompi(empresaId: string) {
  const db = crearClienteAdmin();
  const { data } = await db.from("credenciales_wompi").select("llave_publica, secreto_integridad, secreto_eventos").eq("empresa_id", empresaId).maybeSingle();
  return data as { llave_publica: string; secreto_integridad: string; secreto_eventos: string } | null;
}
