import type { Metadata } from "next";
import { FormAccion } from "@/components/form-accion";
import { SelectorSede } from "@/components/selector-sede";
import { Campo, Intro, Mensaje, Tarjeta, TituloTarjeta, formatoCOP } from "@/components/ui";
import { PuntoDeVenta, type ProductoPOS } from "@/components/vender/punto-de-venta";
import { abrirCaja } from "@/lib/acciones/ventas";
import { MATERIALES, type Material } from "@/lib/formato";
import { sedeActiva } from "@/lib/sede-activa";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Vender" };

export default async function Vender() {
  const s = await exigirModulo("vender");
  const { actual, opciones, fija } = await sedeActiva(s);
  const supabase = await crearClienteServidor();
  if (!actual) return <Mensaje tono="warn">No tienes una sede activa asignada. Pide a la administración que te asigne una.</Mensaje>;

  const [{ data: caja }, { data: prods }, { data: emp }] = await Promise.all([
    supabase.from("cajas").select("id, base, abierta_at").eq("sede_id", actual.id).is("cerrada_at", null).maybeSingle(),
    supabase.from("productos").select("id, codigo, nombre, material, kilataje, peso_gramos, piedra, precio, stock(sede_id, cantidad)").eq("activo", true).order("nombre").limit(2000),
    supabase.from("empresas").select("separe_abono_min_pct, separe_plazo_dias, iva_pct").eq("id", s.empresa.id).single(),
  ]);

  const productos: ProductoPOS[] = (prods ?? []).map((p) => ({
    id: p.id, codigo: p.codigo, nombre: p.nombre, material: p.material as Material, precio: p.precio,
    detalle: [MATERIALES[p.material as Material], p.kilataje, p.peso_gramos ? `${String(p.peso_gramos).replace(".", ",")} g` : null, p.piedra].filter(Boolean).join(" · "),
    stock: (p.stock as { sede_id: string; cantidad: number }[]).find((x) => x.sede_id === actual.id)?.cantidad ?? 0,
  })).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));

  return (
    <div className="flex flex-col gap-5">
      <Intro acciones={<SelectorSede actual={actual.id} opciones={opciones} fija={fija} />}>
        Escanea, agrega y cobra. De contado o con plan separe.
      </Intro>
      {!caja ? (
        <Tarjeta className="mx-auto w-full max-w-md">
          <TituloTarjeta titulo={`Abrir caja · ${actual.nombre}`} sub="Para vender, primero abre la caja con la base en efectivo" />
          <FormAccion accion={abrirCaja} boton="Abrir caja" deshabilitado={!s.puedeEscribir}>
            <input type="hidden" name="sede_id" value={actual.id} />
            <Campo etiqueta="Base en efectivo" name="base" type="number" min="0" defaultValue="300000" />
          </FormAccion>
        </Tarjeta>
      ) : (
        <>
          <p className="m-0 -mt-2 text-xs text-muted">Caja abierta con base de {formatoCOP(caja.base)}.</p>
          <PuntoDeVenta
            sedeId={actual.id} productos={productos} empresa={s.empresa.nombre} deshabilitado={!s.puedeEscribir}
            abonoMinPct={emp?.separe_abono_min_pct ?? 20} plazoDias={emp?.separe_plazo_dias ?? 60} ivaPct={Number(emp?.iva_pct ?? 19)}
          />
        </>
      )}
    </div>
  );
}
