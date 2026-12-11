import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Boton, Campo, Pildora, Tarjeta, TituloTarjeta } from "@/components/ui";
import { alternarSede, guardarSede } from "@/lib/acciones/ajustes";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sedes" };

type Sede = { id: string; nombre: string; direccion: string | null; ciudad: string | null; telefono: string | null; whatsapp: string | null; activa: boolean };

function CamposSede({ sede }: { sede?: Sede }) {
  return (
    <>
      {sede && <input type="hidden" name="id" value={sede.id} />}
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Nombre" name="nombre" defaultValue={sede?.nombre} required placeholder="Sede Centro" />
        <Campo etiqueta="Ciudad" name="ciudad" defaultValue={sede?.ciudad ?? ""} />
      </div>
      <Campo etiqueta="Dirección" name="direccion" defaultValue={sede?.direccion ?? ""} />
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Teléfono" name="telefono" defaultValue={sede?.telefono ?? ""} />
        <Campo etiqueta="WhatsApp de la sede" name="whatsapp" defaultValue={sede?.whatsapp ?? ""} />
      </div>
    </>
  );
}

export default async function Sedes() {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") redirect("/ajustes/suscripcion");
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("sedes").select("id, nombre, direccion, ciudad, telefono, whatsapp, activa").order("created_at");
  const sedes = (data ?? []) as Sede[];

  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
      {sedes.map((sede, i) => (
        <Tarjeta key={sede.id} delay={0.1 + i * 0.06}>
          <TituloTarjeta titulo={sede.nombre} sub={sede.ciudad ?? "Ciudad por definir"}>
            <Pildora tono={sede.activa ? "ok" : "neutro"}>{sede.activa ? "Activa" : "Inactiva"}</Pildora>
          </TituloTarjeta>
          <FormAccion accion={guardarSede} boton="Guardar sede" deshabilitado={!s.puedeEscribir}>
            <CamposSede sede={sede} />
          </FormAccion>
          <form action={alternarSede.bind(null, sede.id, !sede.activa)} className="flex justify-end border-t border-line pt-3">
            <Boton type="submit" variante="fantasma" disabled={!s.puedeEscribir}>{sede.activa ? "Desactivar sede" : "Activar sede"}</Boton>
          </form>
        </Tarjeta>
      ))}
      <Tarjeta delay={0.1 + sedes.length * 0.06}>
        <TituloTarjeta titulo="Nueva sede" sub="El número de sedes depende del plan" />
        <FormAccion accion={guardarSede} boton="Crear sede" deshabilitado={!s.puedeEscribir}>
          <CamposSede />
        </FormAccion>
      </Tarjeta>
    </div>
  );
}
