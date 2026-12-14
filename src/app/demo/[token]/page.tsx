import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Lampara } from "@/components/lampara-tema";
import { DemoInvitadoCarrusel } from "@/components/plataforma/demo-invitado-carrusel";
import { invitacionValida } from "@/lib/demo-invitados";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";

export const metadata: Metadata = { title: "Demo", robots: { index: false, follow: false } };

const ROLES = [
  { rol: "superadmin", nombre: "Valentina Ortiz", cargo: "Superadministradora", texto: "La dueña: todo el sistema, sedes y mensualidad." },
  { rol: "admin", nombre: "Andrés Mejía", cargo: "Administrador", texto: "Su sede: equipo, inventario y caja." },
  { rol: "asesor", nombre: "Camila Rojas", cargo: "Asesora de venta", texto: "Vende, separa y atiende clientes." },
  { rol: "contador", nombre: "Julián Pardo", cargo: "Contador", texto: "Reportes, facturación y nómina." },
] as const;

/** Entrada a la demo con un enlace de invitación: se elige el carné y se entra sin correo. */
export default async function DemoInvitado({ params, searchParams }: PageProps<"/demo/[token]">) {
  const { token } = await params;
  const { error } = await searchParams;
  const inv = await invitacionValida(token);
  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado titulo="Demo" acciones={<Lampara />} />
      <main className="vidrio animate-bi relative z-[2] mx-auto mt-[-44px] flex max-w-[1000px] flex-col gap-5 rounded-[40px] border border-borde bg-panel px-[clamp(18px,3vw,32px)] pb-8 pt-[76px] shadow-suave max-md:mt-3.5 max-md:pt-8">
        {!inv ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <h2 className="m-0 text-[22px] font-light">Este enlace ya no está activo</h2>
            <p className="m-0 max-w-md text-sm text-muted">Venció o fue desactivado. Pide a {NOMBRE_PLATAFORMA} un enlace nuevo para ver la demo.</p>
          </div>
        ) : (
          <>
            {error && <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-3 text-sm text-bad-fg">No se pudo abrir la demo. Intenta de nuevo.</p>}
            <div className="flex flex-col gap-1 text-center">
              <h2 className="m-0 text-[22px] font-light tracking-[-0.01em]">¡Hola, {inv.nombre}! Elige con quién entras</h2>
              <p className="m-0 text-sm text-muted">Es una joyería de ejemplo con datos ficticios. Elige un carné e ingresa con <strong className="font-medium text-text">demo@prueba.com</strong> y el código <strong className="font-medium text-text">123456</strong>.</p>
            </div>
            <DemoInvitadoCarrusel token={token} items={ROLES.map((r) => ({
              clave: `demo:${r.rol}`, etiqueta: "Entrar a la demo",
              datos: { nombre: r.nombre, cargo: r.cargo, sede: r.texto, foto: `/demo/avatares/${r.rol}.svg`, empresa: { nombre: "Joyería Demo", slug: "demo" } },
            }))} />
          </>
        )}
      </main>
    </div>
  );
}
