import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearReferencia, urlCheckout } from "@/lib/wompi";

/** Lleva a la superadministradora al checkout de Wompi con el valor del plan. */
export async function GET(request: NextRequest) {
  const s = await obtenerSesion();
  if (!s || s.perfil.rol !== "superadmin" || !s.suscripcion) {
    return NextResponse.redirect(new URL("/inicio", request.url));
  }
  const anual = request.nextUrl.searchParams.get("ciclo") === "anual";
  const supabase = await crearClienteServidor();
  const { data: plan } = await supabase.from("planes").select("precio_mensual, precio_anual").eq("id", s.suscripcion.plan_id).single();
  if (!plan) return NextResponse.redirect(new URL("/ajustes/suscripcion", request.url));

  const meses = anual && plan.precio_anual ? 12 : 1;
  const monto = meses === 12 ? plan.precio_anual! : plan.precio_mensual;
  const base = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;
  try {
    const url = urlCheckout({
      referencia: crearReferencia(s.empresa.id, meses),
      montoCentavos: monto * 100,
      redireccion: `${base}/ajustes/suscripcion?pago=retorno`,
      email: s.email,
    });
    return NextResponse.redirect(url);
  } catch {
    return NextResponse.redirect(new URL("/ajustes/suscripcion?pago=sin-configurar", request.url));
  }
}
