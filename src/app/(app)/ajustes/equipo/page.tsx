import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Campo, Pildora, Selector, Tarjeta, TituloTarjeta } from "@/components/ui";
import { actualizarUsuario, crearUsuario } from "@/lib/acciones/ajustes";
import { NOMBRE_ROL, type Rol } from "@/lib/permisos";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Equipo" };

const ROLES = Object.entries(NOMBRE_ROL) as [Rol, string][];

function OpcionesSede({ sedes, todas = true }: { sedes: { id: string; nombre: string }[]; todas?: boolean }) {
  return (
    <>
      {todas && <option value="">Todas las sedes</option>}
      {sedes.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
    </>
  );
}

export default async function Equipo() {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") redirect("/ajustes/suscripcion");
  const supabase = await crearClienteServidor();
  const [{ data: personas }, { data: sedes }] = await Promise.all([
    supabase.from("perfiles").select("id, nombre, rol, sede_id, activo, documento").order("nombre"),
    supabase.from("sedes").select("id, nombre").eq("activa", true).order("nombre"),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <Tarjeta delay={0.1}>
        <TituloTarjeta titulo="Agregar persona" sub="Se crea su acceso con una contraseña temporal" />
        <FormAccion accion={crearUsuario} boton="Crear acceso" deshabilitado={!s.puedeEscribir}>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
            <Campo etiqueta="Nombre completo" name="nombre" required />
            <Campo etiqueta="Correo" name="email" type="email" required />
            <Campo etiqueta="Documento" name="documento" />
            <Campo etiqueta="Teléfono" name="telefono" />
            <Selector etiqueta="Rol" name="rol" defaultValue="asesor">
              {ROLES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </Selector>
            <Selector etiqueta="Sede" name="sede_id" defaultValue={sedes?.[0]?.id ?? ""}>
              <OpcionesSede sedes={sedes ?? []} />
            </Selector>
          </div>
        </FormAccion>
      </Tarjeta>

      <Tarjeta delay={0.16}>
        <TituloTarjeta titulo="Equipo" sub={`${(personas ?? []).filter((p) => p.activo).length} personas activas`} />
        {(personas ?? []).map((p) => {
          const yo = p.id === s.userId;
          return (
            <div key={p.id} className="flex flex-col gap-2 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-3">
                <span className="flex flex-col">
                  <span className="font-medium">{p.nombre}{yo && " (tú)"}</span>
                  <span className="text-xs text-muted">{NOMBRE_ROL[p.rol as Rol]}{p.documento ? ` · CC ${p.documento}` : ""}</span>
                </span>
                <Pildora tono={p.activo ? "ok" : "neutro"}>{p.activo ? "Activo" : "Inactivo"}</Pildora>
              </div>
              {!yo && (
                <FormAccion accion={actualizarUsuario} boton="Guardar" deshabilitado={!s.puedeEscribir}>
                  <input type="hidden" name="id" value={p.id} />
                  <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
                    <Selector etiqueta="Rol" name="rol" defaultValue={p.rol}>
                      {ROLES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                    </Selector>
                    <Selector etiqueta="Sede" name="sede_id" defaultValue={p.sede_id ?? ""}>
                      <OpcionesSede sedes={sedes ?? []} />
                    </Selector>
                    <Selector etiqueta="Estado" name="activo" defaultValue={String(p.activo)}>
                      <option value="true">Activo</option>
                      <option value="false">Inactivo (sin acceso)</option>
                    </Selector>
                  </div>
                </FormAccion>
              )}
            </div>
          );
        })}
      </Tarjeta>
    </div>
  );
}
