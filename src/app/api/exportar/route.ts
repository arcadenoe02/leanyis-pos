import { NextResponse } from "next/server";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

// Tablas de la empresa que se exportan (crece con cada fase).
const TABLAS = ["empresas", "sedes", "perfiles", "suscripciones", "pagos_suscripcion", "precios_metal", "productos", "stock",
  "movimientos_inventario", "clientes", "cajas", "ventas", "venta_items", "pagos", "horarios", "turnos", "horas_extra"] as const;

/** Copia completa de los datos de la empresa. Funciona siempre, incluso en solo lectura. */
export async function GET() {
  const s = await obtenerSesion();
  if (!s || !["superadmin", "contador"].includes(s.perfil.rol)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const supabase = await crearClienteServidor();
  const datos: Record<string, unknown> = { exportado: new Date().toISOString(), empresa: s.empresa.nombre };
  for (const t of TABLAS) {
    const { data } = await supabase.from(t).select("*"); // RLS limita a la empresa del usuario
    datos[t] = data ?? [];
  }
  const fecha = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(datos, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${s.empresa.slug}-${fecha}.json"`,
    },
  });
}
