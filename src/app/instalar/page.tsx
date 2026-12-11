import type { Metadata } from "next";
import Link from "next/link";
import { Encabezado } from "@/components/encabezado";
import { FormAccion } from "@/components/form-accion";
import { Lampara } from "@/components/lampara-tema";
import { Campo } from "@/components/ui";
import { instalar } from "@/lib/acciones/instalar";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Instalación" };

export default async function Instalar() {
  const configurada = Boolean(process.env.INSTALACION_CLAVE);
  const { data: libre, error } = configurada ? await crearClienteAdmin().rpc("plataforma_sin_dueno") : { data: false, error: null };
  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado titulo="Instalación" acciones={<Lampara />} />
      <div className="vidrio animate-bi relative mx-auto mt-[-44px] flex max-w-[640px] flex-col gap-5 rounded-[40px] border border-borde bg-panel px-[clamp(18px,3vw,32px)] pb-8 pt-[76px] shadow-suave max-md:mt-3.5 max-md:pt-8">
        {error ? (
          <p role="alert" className="m-0 text-[15px] text-bad-fg">No se pudo consultar la base de datos. Revisa que las migraciones se hayan aplicado y las variables de Supabase en Firebase App Hosting.</p>
        ) : !configurada ? (
          <p className="m-0 text-[15px] text-muted">La instalación está cerrada. <Link href="/login">Ir a iniciar sesión</Link>.</p>
        ) : !libre ? (
          <p className="m-0 text-[15px] text-muted">La plataforma ya tiene dueño. <Link href="/login">Ir a iniciar sesión</Link>.</p>
        ) : (
          <>
            <p className="m-0 text-[15px] text-muted">
              Crea tu cuenta de dueño de la plataforma. Esta página funciona una sola vez; luego das de alta a cada joyería desde tu panel.
            </p>
            <FormAccion accion={instalar} boton="Crear mi cuenta">
              <Campo etiqueta="Clave de instalación" name="clave_instalacion" type="password" required autoComplete="off" />
              <Campo etiqueta="Tu nombre" name="nombre" required autoComplete="name" />
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
                <Campo etiqueta="Correo" name="email" type="email" required autoComplete="username" />
                <Campo etiqueta="Contraseña (mínimo 10)" name="password" type="password" minLength={10} required autoComplete="new-password" />
              </div>
            </FormAccion>
          </>
        )}
      </div>
    </div>
  );
}
