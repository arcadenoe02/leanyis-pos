import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormProducto } from "@/components/inventario/form-producto";
import { Tarjeta, TituloTarjeta } from "@/components/ui";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nueva pieza" };

export default async function NuevaPieza() {
  const s = await exigirModulo("inventario");
  if (!["superadmin", "admin"].includes(s.perfil.rol)) redirect("/inventario");
  const supabase = await crearClienteServidor();
  const [{ data: sedes }, { data: metales }] = await Promise.all([
    supabase.from("sedes").select("id, nombre").eq("activa", true).order("created_at"),
    supabase.from("precios_metal").select("clave, nombre, precio_gramo").order("orden"),
  ]);
  const disponibles = s.perfil.sede_id ? (sedes ?? []).filter((x) => x.id === s.perfil.sede_id) : sedes ?? [];
  return (
    <Tarjeta delay={0.05}>
      <TituloTarjeta titulo="Nueva pieza" sub="Al guardar se genera su código y su QR" />
      <FormProducto sedes={disponibles} metales={metales ?? []} deshabilitado={!s.puedeEscribir} />
    </Tarjeta>
  );
}
