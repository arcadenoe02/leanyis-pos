import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Lampara } from "@/components/lampara-tema";
import { FormLogin } from "./form-login";

export const metadata: Metadata = { title: "Ingresar" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { e } = await searchParams;
  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado titulo="Bienvenida" acciones={<Lampara />} />
      <div className="vidrio animate-bi relative mx-auto mt-[-44px] flex max-w-[640px] flex-col gap-5 rounded-[40px] border border-borde bg-panel px-[clamp(18px,3vw,32px)] pb-8 pt-[76px] shadow-suave max-md:mt-3.5 max-md:pt-8">
        <p className="m-0 text-[15px] text-muted">
          Ingresa con el correo y la contraseña que te dio tu joyería. Al entrar se registra tu hora de llegada en la sede.
        </p>
        {e === "perfil" && (
          <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-3 text-sm text-bad-fg">
            Tu usuario no tiene un perfil activo. Pide a la administración que te habilite.
          </p>
        )}
        <FormLogin />
      </div>
    </div>
  );
}
