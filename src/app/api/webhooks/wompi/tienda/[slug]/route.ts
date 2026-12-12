import { NextResponse } from "next/server";
import { aplicarTransaccionPedido } from "@/lib/pagos-tienda";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { llavesWompi } from "@/lib/tienda";
import { verificarEvento } from "@/lib/wompi";

/**
 * Eventos de Wompi de cada joyería. En el dashboard de Wompi de la joyería,
 * URL de eventos = /api/webhooks/wompi/tienda/<slug>. Se verifica con SU secreto de eventos.
 */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return NextResponse.json({ error: "tienda" }, { status: 404 });
  const db = crearClienteAdmin();
  const { data: e } = await db.from("empresas").select("id").eq("slug", slug).maybeSingle();
  const llaves = e ? await llavesWompi(e.id) : null;
  if (!e || !llaves) return NextResponse.json({ error: "tienda sin pagos" }, { status: 404 });

  const ev = verificarEvento(await request.json().catch(() => null), llaves.secreto_eventos);
  if (!ev) return NextResponse.json({ error: "firma inválida" }, { status: 401 });
  const tx = ev.data.transaction;
  if (ev.event !== "transaction.updated" || !tx) return NextResponse.json({ ok: true, ignorado: true });
  try {
    return NextResponse.json({ ok: true, resultado: await aplicarTransaccionPedido(e.id, tx) });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
