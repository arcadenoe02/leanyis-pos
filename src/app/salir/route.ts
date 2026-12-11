import { NextResponse, type NextRequest } from "next/server";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Cierra la sesión (p. ej. usuario desactivado) y vuelve al login con el motivo. */
export async function GET(request: NextRequest) {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  const url = new URL("/login", request.url);
  const e = request.nextUrl.searchParams.get("e");
  if (e) url.searchParams.set("e", e);
  return NextResponse.redirect(url);
}
