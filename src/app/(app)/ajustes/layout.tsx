import { PestanasAjustes } from "./pestanas";
import { exigirModulo } from "@/lib/sesion";

export default async function AjustesLayout({ children }: LayoutProps<"/ajustes">) {
  const s = await exigirModulo("ajustes");
  const items = s.perfil.rol === "superadmin"
    ? [{ etiqueta: "Empresa", href: "/ajustes" }, { etiqueta: "Sedes", href: "/ajustes/sedes" }, { etiqueta: "Equipo", href: "/ajustes/equipo" }, { etiqueta: "Mensualidad", href: "/ajustes/suscripcion" }]
    : [{ etiqueta: "Mensualidad", href: "/ajustes/suscripcion" }];
  return (
    <div className="flex flex-col gap-5">
      <PestanasAjustes items={items} />
      {children}
    </div>
  );
}
