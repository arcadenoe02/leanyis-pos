import type { Metadata } from "next";
import { FormAccion } from "@/components/form-accion";
import { Pildora, Tarjeta, TituloTarjeta } from "@/components/ui";
import { quitarAutenticador } from "@/lib/acciones/equipos";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Vincular } from "./vincular";
import { MiFoto } from "./mi-foto";
import { CARGO } from "@/components/carne/carne";

export const metadata: Metadata = { title: "Seguridad" };

export default async function Seguridad() {
  const s = await exigirSesion();
  const supabase = await crearClienteServidor();
  const { data: activo } = await supabase.rpc("mi_autenticador");
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-4">
      <Tarjeta>
        <TituloTarjeta titulo="Mi carné" sub="Tu foto y tus datos en la pantalla de ingreso" />
        <MiFoto datos={{ nombre: s.perfil.nombre, cargo: CARGO[s.perfil.rol] ?? s.perfil.rol, sede: s.sede?.nombre ?? "Todas las sedes", foto: s.perfil.foto, empresa: s.empresa }} />
      </Tarjeta>
      <Tarjeta delay={0.05}>
        <TituloTarjeta titulo="App autenticadora" sub="Ingresa con un código de Google o Microsoft Authenticator, sin esperar el correo">
          <Pildora tono={activo ? "ok" : "neutro"}>{activo ? "Activa" : "Sin vincular"}</Pildora>
        </TituloTarjeta>
        <Vincular activo={!!activo} />
        {activo && (
          <FormAccion accion={quitarAutenticador} boton="Desvincular la app" variante="peligro" className="!gap-2">
            <></>
          </FormAccion>
        )}
      </Tarjeta>
      <Tarjeta delay={0.08}>
        <TituloTarjeta titulo="Este equipo" sub="Así lo reconoce la administración" />
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="codigo-equipo !text-lg">{s.equipo.codigo ?? "—"}</span>
          <span className="text-muted">
            {s.perfil.rol === "asesor" ? "Autorizado para tu sede." : "Tu ingreso desde este equipo queda registrado en Ajustes › Accesos."}
          </span>
        </div>
      </Tarjeta>
    </div>
  );
}
