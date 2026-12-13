import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Lampara } from "@/components/lampara-tema";
import { FormLogin, type PersonaReciente } from "./form-login";
import { leerRecientes, ocultarCorreo } from "@/lib/recientes";
import { hashLlave, llaveEquipo } from "@/lib/equipo";
import { crearClienteAdmin } from "@/lib/supabase/admin";

/** Joyería a la que pertenece este equipo (si ya está registrado), para mostrar su logo. */
async function empresaDelEquipo(): Promise<{ nombre: string; slug: string } | null> {
  const llave = await llaveEquipo();
  if (!llave) return null;
  try {
    const { data } = await crearClienteAdmin().from("dispositivos").select("empresas(nombre, slug)").eq("token_hash", hashLlave(llave)).limit(1).maybeSingle();
    return (data?.empresas as unknown as { nombre: string; slug: string } | null) ?? null;
  } catch { return null; }
}

export const metadata: Metadata = { title: "Ingresar" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { e } = await searchParams;
  const recientes: PersonaReciente[] = (await leerRecientes()).map((r, i) => ({
    i, nombre: r.n, rol: r.r as PersonaReciente["rol"], sede: r.s, foto: r.f, empresa: r.em, correo: ocultarCorreo(r.e),
  }));
  const empresa = recientes[0]?.empresa ?? (await empresaDelEquipo());
  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado titulo="Bienvenida" acciones={<Lampara />} empresa={empresa ?? undefined} />
      <div className="vidrio animate-bi relative mx-auto mt-[-44px] flex max-w-[1000px] flex-col gap-5 rounded-[40px] border border-borde bg-panel px-[clamp(18px,3vw,32px)] pb-8 pt-[76px] shadow-suave max-md:mt-3.5 max-md:pt-8">
        {e === "perfil" && (
          <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-3 text-sm text-bad-fg">
            Tu usuario no tiene un perfil activo. Pide a la administración que te habilite.
          </p>
        )}
        <FormLogin recientes={recientes} empresa={empresa} />
      </div>
    </div>
  );
}
