import { NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { leerReferencia, verificarEvento } from "@/lib/wompi";

/**
 * Webhook de Wompi (configúralo en el dashboard: URL de eventos → /api/webhooks/wompi).
 * Solo confía en eventos con checksum válido. El registro es idempotente por id de transacción.
 */
export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const ev = verificarEvento(cuerpo);
  if (!ev) return NextResponse.json({ error: "firma inválida" }, { status: 401 });

  const tx = ev.data.transaction;
  if (ev.event !== "transaction.updated" || !tx || tx.status !== "APPROVED" || tx.currency !== "COP") {
    return NextResponse.json({ ok: true, ignorado: true });
  }
  const ref = leerReferencia(tx.reference);
  if (!ref) return NextResponse.json({ ok: true, ignorado: "referencia ajena" });

  const admin = crearClienteAdmin();
  // Validar que el monto corresponda al plan (evita pagos parciales manipulados)
  const { data: sus } = await admin.from("suscripciones").select("plan_id, planes(precio_mensual, precio_anual)").eq("empresa_id", ref.empresaId).single();
  const planes = sus?.planes as unknown as { precio_mensual: number; precio_anual: number | null } | undefined;
  if (!planes) return NextResponse.json({ error: "empresa desconocida" }, { status: 404 });
  const esperado = ref.meses === 12 && planes.precio_anual ? planes.precio_anual : planes.precio_mensual * ref.meses;
  const pagado = Math.round(tx.amount_in_cents / 100);
  if (pagado < esperado) {
    await admin.from("auditoria").insert({ empresa_id: ref.empresaId, accion: "pago_monto_incorrecto", detalle: { tx: tx.id, pagado, esperado } });
    return NextResponse.json({ ok: true, ignorado: "monto" });
  }

  const { error } = await admin.rpc("registrar_pago_suscripcion", {
    p_empresa: ref.empresaId, p_monto: pagado, p_meses: ref.meses, p_proveedor: "wompi", p_referencia: `wompi:${tx.id}`,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
