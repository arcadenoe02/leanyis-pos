import "server-only";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import type { Metodo } from "@/lib/formato";
import { construirPOS, enviarMatias } from "./matias";

/**
 * Emite (o reintenta) el documento electrónico de una venta pagada.
 * Usa la llave de servicio: llamar solo después de verificar que la venta es de la empresa del usuario.
 * Nunca lanza: deja el resultado guardado en documentos_dian.
 */
export async function emitirDocumentoVenta(ventaId: string, { soloAutomatico = false } = {}): Promise<{ estado: string; mensaje: string }> {
  const db = crearClienteAdmin();
  const { data: v } = await db.from("ventas")
    .select("id, empresa_id, numero, total, created_at, estado, asesor_id, sedes(direccion), venta_items(codigo, descripcion, cantidad, total), pagos(metodo, monto, anulado), clientes(nombre, documento, email, puntos)")
    .eq("id", ventaId).maybeSingle();
  if (!v) return { estado: "error", mensaje: "Venta no encontrada." };
  const [{ data: cfg }, { data: cred }, { data: emp }, { data: cajero }] = await Promise.all([
    db.from("config_dian").select("*").eq("empresa_id", v.empresa_id).maybeSingle(),
    db.from("credenciales_dian").select("token").eq("empresa_id", v.empresa_id).maybeSingle(),
    db.from("empresas").select("iva_pct").eq("id", v.empresa_id).single(),
    db.from("perfiles").select("nombre").eq("id", v.asesor_id).maybeSingle(),
  ]);
  if (!cfg?.activo) return { estado: "inactivo", mensaje: "La facturación electrónica no está activa." };
  if (soloAutomatico && !cfg.envio_automatico) return { estado: "manual", mensaje: "Envío manual." };
  if (!cred?.token) return { estado: "error", mensaje: "Falta la llave de MATIAS en la configuración." };

  const { data: doc, error } = await db.rpc("reservar_documento_dian", { p_venta: ventaId });
  if (error || !doc) return { estado: "error", mensaje: error?.message.replace(/^.*?ERROR:\s*/, "") ?? "No se pudo reservar el número." };
  const d = doc as { id: string; numero: number; estado: string; intentos: number };
  if (d.estado === "aceptado") return { estado: "aceptado", mensaje: "Ya estaba aceptado por la DIAN." };

  const cuerpo = construirPOS({
    numero: v.numero, created_at: v.created_at, total: v.total, cajero: cajero?.nombre ?? "Caja",
    sede_direccion: (v.sedes as unknown as { direccion: string | null } | null)?.direccion ?? null,
    items: v.venta_items as { codigo: string; descripcion: string; cantidad: number; total: number }[],
    pagos: (v.pagos as { metodo: Metodo; monto: number; anulado: boolean }[]).filter((p) => !p.anulado),
    cliente: v.clientes as unknown as { nombre: string; documento: string | null; email: string | null; puntos: number } | null,
  }, { resolucion_numero: cfg.resolucion_numero, prefijo: cfg.prefijo, terminal: cfg.terminal, iva_pct: Number(emp?.iva_pct ?? 19) }, d, NOMBRE_PLATAFORMA);

  const r = await enviarMatias(cfg.api_url, cred.token, cuerpo);
  await db.from("documentos_dian").update({
    estado: r.estado, cufe: r.cufe ?? null, uuid_envio: r.uuid ?? null, mensaje: r.mensaje.slice(0, 1000),
    qr_url: r.qr ?? null, pdf_url: r.pdf ?? null, intentos: d.intentos + 1, enviado_at: new Date().toISOString(),
    respuesta: (r.respuesta ?? null) as never,
  }).eq("id", d.id);
  return { estado: r.estado, mensaje: r.mensaje };
}
