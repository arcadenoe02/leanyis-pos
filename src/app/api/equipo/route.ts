import { NextResponse, type NextRequest } from "next/server";
import { asegurarLlaveEquipo } from "@/lib/equipo";

/** Da a este navegador su llave de equipo y vuelve a la app. */
export async function GET(request: NextRequest) {
  await asegurarLlaveEquipo();
  return NextResponse.redirect(new URL("/inicio", request.url));
}
