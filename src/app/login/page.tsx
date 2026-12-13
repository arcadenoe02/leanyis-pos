import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Lampara } from "@/components/lampara-tema";
import { FormLogin, type PersonaReciente } from "./form-login";
import { leerRecientes, ocultarCorreo } from "@/lib/recientes";

export const metadata: Metadata = { title: "Ingresar" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { e } = await searchParams;
  const recientes: PersonaReciente[] = (await leerRecientes()).map((r, i) => ({
    i, nombre: r.n, rol: r.r as PersonaReciente["rol"], sede: r.s, foto: r.f, empresa: r.em, correo: ocultarCorreo(r.e),
  }));
  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado titulo="Bienvenida" acciones={<Lampara />} empresa={recientes[0]?.empresa ?? undefined} />
      <div className="vidrio animate-bi relative mx-auto mt-[-44px] flex max-w-[1000px] flex-col gap-5 rounded-[40px] border border-borde bg-panel px-[clamp(18px,3vw,32px)] pb-8 pt-[76px] shadow-suave max-md:mt-3.5 max-md:pt-8">
        {e === "perfil" && (
          <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-3 text-sm text-bad-fg">
            Tu usuario no tiene un perfil activo. Pide a la administración que te habilite.
          </p>
        )}
        <FormLogin recientes={recientes} />
      </div>
    </div>
  );
}
