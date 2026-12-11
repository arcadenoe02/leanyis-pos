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
  const { data: precio } = await supabase.rpc("precio_de_suscripcion", { p_empresa: s.empresa.id }).maybeSingle<{ mensual: number; anual: number | null }>();
  if (!precio) return NextResponse.redirect(new URL("/ajustes/suscripcion", request.url));

  const meses = anual && precio.anual ? 12 : 1;
  const monto = meses === 12 ? precio.anual! : precio.mensual;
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
