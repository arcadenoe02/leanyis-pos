import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Encabezado } from "@/components/encabezado";
import { Lampara } from "@/components/lampara-tema";
import { DemoCarrusel } from "@/components/plataforma/demo-carrusel";
import { esPlataformaAdmin } from "@/lib/sesion";

export const metadata: Metadata = { title: "Entrar a la demo" };

const ROLES = [
  { rol: "superadmin", titulo: "Superadministrador(a)", texto: "Todo el sistema, sedes y mensualidad." },
  { rol: "admin", titulo: "Administrador(a)", texto: "Su sede: equipo, inventario y caja." },
  { rol: "asesor", titulo: "Asesor(a) de venta", texto: "Vende, separa y atiende clientes." },
  { rol: "contador", titulo: "Contador(a)", texto: "Reportes, facturación y nómina." },
] as const;

const EMPRESA_DEMO = { nombre: "Joyería Demo", slug: "demo" };

/** El dueño de la plataforma elige con qué carné entra a la empresa demo. */
export default async function EntrarDemo({ searchParams }: PageProps<"/plataforma/demo">) {
  if (!(await esPlataformaAdmin())) redirect("/login");
  const { error } = await searchParams;
  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado titulo="Demo" acciones={<Lampara />} />
      <main className="vidrio animate-bi relative z-[2] mx-auto mt-[-44px] flex max-w-[1000px] flex-col gap-6 rounded-[40px] border border-borde bg-panel px-[clamp(18px,3vw,32px)] pb-8 pt-[76px] shadow-suave max-md:mt-3.5 max-md:pt-8">
        {error && <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-3 text-sm text-bad-fg">No se pudo abrir la demo. Intenta de nuevo.</p>}
        <div className="flex flex-col gap-1 text-center">
          <h2 className="m-0 text-[22px] font-light tracking-[-0.01em]">¿Con qué carné entras?</h2>
          <p className="m-0 text-sm text-muted">Datos de prueba, sin información de clientes reales. Puedes cambiar de rol desde el menú flotante.</p>
        </div>
        <DemoCarrusel items={ROLES.map((r) => ({ clave: `demo:${r.rol}`, etiqueta: "Entrar a la demo", datos: { nombre: r.titulo, cargo: "Demo", sede: r.texto, empresa: EMPRESA_DEMO } }))} />
        <Link href="/plataforma" className="self-center text-sm text-muted no-underline hover:text-text">← Volver a Plataforma</Link>
      </main>
    </div>
  );
}
