import { PestanasAjustes } from "./pestanas";
import { exigirModulo } from "@/lib/sesion";

export default async function AjustesLayout({ children }: LayoutProps<"/ajustes">) {
  const s = await exigirModulo("ajustes");
  const rol = s.perfil.rol;
  const items = rol === "superadmin"
    ? [{ etiqueta: "Empresa", href: "/ajustes" }, { etiqueta: "Sedes", href: "/ajustes/sedes" }, { etiqueta: "Equipo", href: "/ajustes/equipo" }, { etiqueta: "Accesos", href: "/ajustes/accesos" }, { etiqueta: "Mensualidad", href: "/ajustes/suscripcion" }]
    : rol === "admin"
      ? [{ etiqueta: "Accesos", href: "/ajustes/accesos" }, { etiqueta: "Mensualidad", href: "/ajustes/suscripcion" }]
      : [{ etiqueta: "Mensualidad", href: "/ajustes/suscripcion" }];
  return (
    <div className="flex flex-col gap-5">
      <PestanasAjustes items={items} />
      {children}
    </div>
  );
}
