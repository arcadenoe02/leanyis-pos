import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { FormProducto, type ProductoForm } from "@/components/inventario/form-producto";
import { FotosPieza } from "@/components/tienda/fotos-pieza";
import { Boton, Campo, Mensaje, Pildora, Selector, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { alternarProducto, moverInventario } from "@/lib/acciones/inventario";
import { MATERIALES, type Material } from "@/lib/formato";
import { qrSvg } from "@/lib/qr";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pieza" };

const TIPO_MOV: Record<string, string> = {
  entrada: "Entrada", venta: "Venta", separe: "Separe", traslado_salida: "Traslado (sale)", traslado_entrada: "Traslado (entra)",
  ajuste: "Ajuste", anulacion: "Anulación", separe_cancelado: "Separe cancelado",
};

export default async function Pieza({ params, searchParams }: PageProps<"/inventario/[id]">) {
  const s = await exigirModulo("inventario");
  const { id } = await params;
  const { creado } = (await searchParams) as Record<string, string>;
  const supabase = await crearClienteServidor();
  const [{ data: p }, { data: sedes }, { data: metales }, { data: movs }] = await Promise.all([
    supabase.from("productos").select("*, stock(sede_id, cantidad)").eq("id", id).maybeSingle(),
    supabase.from("sedes").select("id, nombre").eq("activa", true).order("created_at"),
    supabase.from("precios_metal").select("clave, nombre, precio_gramo").order("orden"),
    supabase.from("movimientos_inventario").select("id, sede_id, cantidad, tipo, referencia, nota, created_at").eq("producto_id", id).order("created_at", { ascending: false }).limit(30),
  ]);
  if (!p) notFound();
  const stock = (p.stock ?? []) as { sede_id: string; cantidad: number }[];
  const puedeEditar = ["superadmin", "admin"].includes(s.perfil.rol);
  const nombreSede = (sid: string) => sedes?.find((x) => x.id === sid)?.nombre ?? "—";
  const qr = await qrSvg(p.codigo);
  const misSedes = s.perfil.sede_id ? (sedes ?? []).filter((x) => x.id === s.perfil.sede_id) : sedes ?? [];

  return (
    <div className="flex flex-col gap-5">
      {creado && <Mensaje tono="ok">Pieza creada con el código {p.codigo}. Imprime su etiqueta QR cuando quieras.</Mensaje>}
      <div className="flex flex-wrap items-start gap-4">
        <section className="inv animate-bi flex flex-[1_1_260px] flex-col gap-3 rounded-3xl p-5">
          <span className="flex items-start justify-between gap-2">
            <span className="flex flex-col gap-0.5">
              <span className="text-lg font-medium">{p.nombre}</span>
              <span className="text-xs text-inv-muted">{MATERIALES[p.material as Material]}{p.kilataje ? ` · ${p.kilataje}` : ""}{p.peso_gramos ? ` · ${String(p.peso_gramos).replace(".", ",")} g` : ""}{p.piedra ? ` · ${p.piedra}` : ""}</span>
            </span>
            {!p.activo && <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs">Inactiva</span>}
          </span>
          <div className="mx-auto w-44 rounded-2xl bg-white p-3" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`Código QR de ${p.codigo}`} />
          <span className="text-center font-mono text-lg tracking-wider">{p.codigo}</span>
          <span className="text-center text-[28px] font-light">{formatoCOP(p.precio)}</span>
          <Link href={`/etiquetas?ids=${p.id}`} className="inline-flex h-[42px] items-center justify-center rounded-full border border-white/30 text-sm text-inv-text no-underline">Imprimir etiqueta</Link>
        </section>

        <Tarjeta delay={0.08} className="flex-[2_1_380px]">
          <TituloTarjeta titulo="Stock por sede" sub="La pieza sale del stock al venderse o al separarse" />
          {(sedes ?? []).map((sd) => {
            const n = stock.find((x) => x.sede_id === sd.id)?.cantidad ?? 0;
            return (
              <div key={sd.id} className="flex items-center justify-between border-t border-line py-2.5">
                <span>{sd.nombre}</span>
                <span className="flex items-center gap-3"><span className="text-lg font-medium">{n}</span><Pildora tono={n === 0 ? "bad" : n <= p.stock_minimo ? "warn" : "ok"}>{n === 0 ? "Sin unidades" : n <= p.stock_minimo ? "Bajo" : "Bien"}</Pildora></span>
              </div>
            );
          })}
          {puedeEditar && (
            <FormAccion accion={moverInventario} boton="Registrar movimiento" deshabilitado={!s.puedeEscribir} className="rounded-2xl bg-chip p-4">
              <input type="hidden" name="producto_id" value={p.id} />
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
                <Selector etiqueta="Movimiento" name="tipo" defaultValue="entrada">
                  <option value="entrada">Entrada de mercancía</option>
                  <option value="traslado">Traslado a otra sede</option>
                  <option value="ajuste">Ajuste (+ o −)</option>
                </Selector>
                <Selector etiqueta="Sede (origen)" name="sede_id">{misSedes.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</Selector>
                <Selector etiqueta="Destino (traslado)" name="destino_id" defaultValue="">
                  <option value="">—</option>
                  {(sedes ?? []).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </Selector>
                <Campo etiqueta="Cantidad" name="cantidad" type="number" defaultValue="1" required />
              </div>
              <Campo etiqueta="Nota" name="nota" placeholder="Proveedor, factura, motivo…" />
            </FormAccion>
          )}
        </Tarjeta>
      </div>

      {puedeEditar && (<>
        <Tarjeta delay={0.12}>
          <TituloTarjeta titulo="Fotos" sub="Para la tienda en línea" />
          <FotosPieza productoId={p.id} iniciales={(p.fotos ?? []) as string[]} publicada={p.publicado_tienda} editable={puedeEditar && s.puedeEscribir} />
        </Tarjeta>
        <Tarjeta delay={0.14}>
          <TituloTarjeta titulo="Datos de la pieza">
            <form action={alternarProducto.bind(null, p.id, !p.activo)}>
              <Boton variante="fantasma" type="submit" disabled={!s.puedeEscribir}>{p.activo ? "Desactivar" : "Activar"}</Boton>
            </form>
          </TituloTarjeta>
          <FormProducto p={p as ProductoForm} sedes={sedes ?? []} metales={metales ?? []} deshabilitado={!s.puedeEscribir} />
        </Tarjeta>
      </>
      )}

      <Tarjeta delay={0.2}>
        <TituloTarjeta titulo="Movimientos" sub="Últimos 30" />
        {(movs ?? []).length === 0 && <span className="text-sm text-muted">Sin movimientos.</span>}
        {(movs ?? []).map((m) => (
          <div key={m.id} className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm">
            <span className="flex flex-col">
              <span className="font-medium">{TIPO_MOV[m.tipo] ?? m.tipo}{m.referencia ? ` · ${m.referencia}` : ""}</span>
              <span className="text-xs text-muted">{nombreSede(m.sede_id)} · {formatoFecha(m.created_at)}{m.nota ? ` · ${m.nota}` : ""}</span>
            </span>
            <span className={m.cantidad > 0 ? "text-teal-ink" : "text-bad-fg"}>{m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}</span>
          </div>
        ))}
      </Tarjeta>
    </div>
  );
}
