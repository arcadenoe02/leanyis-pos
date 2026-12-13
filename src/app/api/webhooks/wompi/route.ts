import { NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { leerReferencia, leerReferenciaSubida, verificarEvento } from "@/lib/wompi";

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
  const admin = crearClienteAdmin();

  // Subida de plan: la base de datos vuelve a cotizar y exige al menos ese monto
  const subida = leerReferenciaSubida(tx.reference);
  if (subida) {
    const pagado = Math.round(tx.amount_in_cents / 100);
    const { error } = await admin.rpc("registrar_subida_plan", {
      p_empresa: subida.empresaId, p_plan: subida.planId, p_monto: pagado, p_referencia: `wompi:${tx.id}`,
    });
    if (error) {
      await admin.from("auditoria").insert({ empresa_id: subida.empresaId, accion: "subida_plan_rechazada", detalle: { tx: tx.id, pagado, error: error.message } });
      return NextResponse.json({ ok: true, ignorado: "subida" });
    }
    return NextResponse.json({ ok: true });
  }

  const ref = leerReferencia(tx.reference);
  if (!ref) return NextResponse.json({ ok: true, ignorado: "referencia ajena" });

  // Validar que el monto corresponda al plan (evita pagos parciales manipulados)
  const { data: precio } = await admin.rpc("precio_de_suscripcion", { p_empresa: ref.empresaId }).maybeSingle<{ mensual: number; anual: number | null }>();
  if (!precio) return NextResponse.json({ error: "empresa desconocida" }, { status: 404 });
  const esperado = ref.meses === 12 && precio.anual ? precio.anual : precio.mensual * ref.meses;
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
