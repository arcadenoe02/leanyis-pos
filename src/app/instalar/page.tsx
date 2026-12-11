import type { Metadata } from "next";
import Link from "next/link";
import { Encabezado } from "@/components/encabezado";
import { FormAccion } from "@/components/form-accion";
import { Lampara } from "@/components/lampara-tema";
import { Campo } from "@/components/ui";
import { instalar } from "@/lib/acciones/instalar";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { SUPABASE_ANON_KEY, SUPABASE_URL, formaLlave, llaveServicio } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Instalación" };

export default async function Instalar() {
  const configurada = Boolean(process.env.INSTALACION_CLAVE);
  let libre = false;
  let error: string | null = null;
  if (configurada) {
    try {
      const r = await crearClienteAdmin().rpc("plataforma_sin_dueno");
      libre = Boolean(r.data);
      if (r.error) error = [r.error.code, r.error.message, r.error.hint].filter(Boolean).join(" · ");
    } catch (e) {
      error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    }
    if (error) console.error("[instalar] consulta a Supabase falló:", error);
  }
  const diagnostico = [
    ["URL de Supabase", SUPABASE_URL ? new URL(SUPABASE_URL).host : "vacía"],
    ["Llave pública (anon)", formaLlave(SUPABASE_ANON_KEY)],
    ["Llave de servicio", formaLlave(llaveServicio())],
  ];
  return (
    <div className="relative px-4 pb-16 pt-5">
      <Encabezado titulo="Instalación" acciones={<Lampara />} />
      <div className="vidrio animate-bi relative mx-auto mt-[-44px] flex max-w-[640px] flex-col gap-5 rounded-[40px] border border-borde bg-panel px-[clamp(18px,3vw,32px)] pb-8 pt-[76px] shadow-suave max-md:mt-3.5 max-md:pt-8">
        {error ? (
          <div role="alert" className="flex flex-col gap-2 text-[15px]">
            <p className="m-0 text-bad-fg">No se pudo consultar la base de datos.</p>
            <code className="block whitespace-pre-wrap break-all rounded-2xl bg-chip px-3 py-2 text-xs text-text">{error}</code>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs text-muted">
              {diagnostico.map(([k, v]) => <li key={k}>{k}: <span className="text-text">{v}</span></li>)}
            </ul>
          </div>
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
