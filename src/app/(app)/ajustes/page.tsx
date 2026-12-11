import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Campo, Tarjeta, TituloTarjeta } from "@/components/ui";
import { guardarEmpresa } from "@/lib/acciones/ajustes";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ajustes" };

export default async function AjustesEmpresa() {
  const s = await exigirSesion();
  if (s.perfil.rol !== "superadmin") redirect("/ajustes/suscripcion");
  const supabase = await crearClienteServidor();
  const { data: e } = await supabase.from("empresas").select("*").eq("id", s.empresa.id).single();

  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
      <Tarjeta delay={0.1}>
        <TituloTarjeta titulo="Empresa" sub="Datos que salen en facturas, tienda y WhatsApp" />
        <FormAccion accion={guardarEmpresa} boton="Guardar" deshabilitado={!s.puedeEscribir}>
          <Campo etiqueta="Nombre comercial" name="nombre" defaultValue={e?.nombre} required />
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="NIT" name="nit" defaultValue={e?.nit ?? ""} placeholder="900.000.000-0" />
            <Campo etiqueta="Teléfono" name="telefono" defaultValue={e?.telefono ?? ""} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="WhatsApp de asesoría" name="whatsapp" defaultValue={e?.whatsapp ?? ""} placeholder="+57 300 000 0000" />
            <Campo etiqueta="Correo de facturación" name="email_facturacion" type="email" defaultValue={e?.email_facturacion ?? ""} />
          </div>
          <Campo etiqueta="Jornada máxima semanal (horas)" name="jornada_semanal_horas" type="number" step="0.5" min="1" max="60"
            defaultValue={e?.jornada_semanal_horas ?? 42} />
          <p className="m-0 text-xs text-muted">
            Desde el 15 de julio de 2026 la jornada máxima legal en Colombia es de 42 horas (Ley 2101 de 2021). Se usa para calcular horas extra en la fase 3.
          </p>
        </FormAccion>
      </Tarjeta>
    </div>
  );
}
