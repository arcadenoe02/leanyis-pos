import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { referenciaSubida, urlCheckout } from "@/lib/wompi";
import type { OpcionPlan } from "@/lib/planes";

/** Lleva a la superadministradora a Wompi para pagar la diferencia prorrateada de una subida de plan. */
export async function GET(request: NextRequest) {
  const volver = (q = "") => NextResponse.redirect(new URL(`/ajustes/suscripcion${q}`, request.url));
  const s = await obtenerSesion();
  if (!s || s.perfil.rol !== "superadmin" || !s.suscripcion) return NextResponse.redirect(new URL("/inicio", request.url));
  const plan = request.nextUrl.searchParams.get("plan") ?? "";
  const supabase = await crearClienteServidor();
  const { data } = await supabase.rpc("opciones_de_plan");
  const op = ((data ?? []) as OpcionPlan[]).find((o) => o.plan_id === plan);
  if (!op || op.tipo !== "subida" || op.motivo || op.monto <= 0) return volver(`/plan/${encodeURIComponent(plan)}`);

  const base = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;
  try {
    const url = urlCheckout({
      referencia: referenciaSubida(s.empresa.id, op.plan_id),
      montoCentavos: op.monto * 100,
      redireccion: `${base}/ajustes/suscripcion?pago=plan`,
      email: s.email,
    });
    return NextResponse.redirect(url);
  } catch {
    return volver("?pago=sin-configurar");
  }
}
