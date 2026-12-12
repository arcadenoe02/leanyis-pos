import "server-only";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { leerReferenciaPedido, type TransaccionWompi } from "@/lib/wompi";

/**
 * Aplica una transacción de Wompi (ya verificada: evento firmado o consulta directa a Wompi)
 * al pedido de la tienda. Comprueba que el pedido sea de esa joyería y que la moneda sea COP.
 */
export async function aplicarTransaccionPedido(empresaId: string, tx: TransaccionWompi) {
  const pedidoId = leerReferenciaPedido(tx.reference);
  if (!pedidoId || tx.currency !== "COP") return "ignorado";
  const db = crearClienteAdmin();
  const { data: p } = await db.from("pedidos_tienda").select("id, empresa_id").eq("id", pedidoId).maybeSingle();
  if (!p || p.empresa_id !== empresaId) return "ignorado";
  const { data, error } = await db.rpc("registrar_pago_pedido", {
    p_pedido: p.id, p_transaccion: `wompi:${tx.id}`, p_estado: tx.status, p_monto: Math.round(tx.amount_in_cents / 100),
  });
  if (error) throw new Error(error.message);
  return data as string;
}
