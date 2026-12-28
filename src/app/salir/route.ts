import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Cierra la sesión de este navegador (p. ej. usuario desactivado) y vuelve al login con el motivo. */
export async function GET(request: NextRequest) {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut({ scope: "local" }); // los invitados de la demo comparten cuenta: no sacar a los demás
  const e = request.nextUrl.searchParams.get("e");
  // Ruta relativa: detrás del proxy de Firebase, request.url puede traer el host interno.
  redirect(e ? `/login?e=${encodeURIComponent(e)}` : "/login");
}
