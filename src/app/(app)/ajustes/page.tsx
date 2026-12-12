import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Campo, Tarjeta, TituloTarjeta } from "@/components/ui";
import { guardarEmpresa } from "@/lib/acciones/ajustes";
import { guardarFidelizacion } from "@/lib/acciones/clientes";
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
      <Tarjeta delay={0.16}>
        <TituloTarjeta titulo="Fidelización" sub="Puntos por compra y niveles Plata, Oro y Esmeralda" />
        <FormAccion accion={guardarFidelizacion} boton="Guardar" deshabilitado={!s.puedeEscribir}>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="fidelizacion_activa" defaultChecked={e?.fidelizacion_activa ?? true} /> Programa de puntos activo</label>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="1 punto por cada ($)" name="puntos_cada" type="number" min="100" defaultValue={e?.puntos_cada ?? 10000} />
            <Campo etiqueta="Cada punto vale ($)" name="valor_punto" type="number" min="1" defaultValue={e?.valor_punto ?? 100} />
            <Campo etiqueta="Nivel Oro desde ($ en 12 meses)" name="nivel_oro" type="number" min="1" defaultValue={e?.nivel_oro ?? 3000000} />
            <Campo etiqueta="Nivel Esmeralda desde ($ en 12 meses)" name="nivel_esmeralda" type="number" min="1" defaultValue={e?.nivel_esmeralda ?? 10000000} />
          </div>
          <p className="m-0 text-xs text-muted">
            Con los valores por defecto el cliente recupera el 1 % de lo que compra. Los puntos se canjean en Vender eligiendo el medio de pago “Puntos de fidelización”.
          </p>
        </FormAccion>
      </Tarjeta>
    </div>
  );
}
