import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

const COLS = [
  ["nombre", "Nombre"], ["documento", "Documento"], ["turnos", "Turnos"], ["min_trabajados", "Horas trabajadas"],
  ["min_ord_diurnos", "Ordinarias diurnas"], ["min_ord_nocturnos", "Ordinarias nocturnas (recargo)"],
  ["min_ord_dominicales", "Dominical/festivo diurnas"], ["min_ord_dominicales_noct", "Dominical/festivo nocturnas"],
  ["min_extra_diurna", "Extra diurna"], ["min_extra_nocturna", "Extra nocturna"],
  ["min_extra_dom_diurna", "Extra dominical diurna"], ["min_extra_dom_nocturna", "Extra dominical nocturna"],
  ["extras_pendientes", "Extras sin aprobar"],
] as const;

/** CSV (separado por ; para Excel en español) con las horas por persona para liquidar la nómina. */
export async function GET(request: NextRequest) {
  const s = await obtenerSesion();
  if (!s || !["superadmin", "admin", "contador"].includes(s.perfil.rol)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const desde = request.nextUrl.searchParams.get("desde") ?? "";
  const hasta = request.nextUrl.searchParams.get("hasta") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return NextResponse.json({ error: "Fechas no válidas" }, { status: 400 });
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("reporte_nomina", { p_desde: desde, p_hasta: hasta });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const celda = (k: string, v: unknown) =>
    k.startsWith("min_") ? (Number(v) / 60).toFixed(2).replace(".", ",") : `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lineas = [COLS.map(([, n]) => n).join(";"), ...((data ?? []) as Record<string, unknown>[]).map((f) => COLS.map(([k]) => celda(k, f[k])).join(";"))];
  return new NextResponse("﻿" + lineas.join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="nomina-${desde}-a-${hasta}.csv"` },
  });
}
