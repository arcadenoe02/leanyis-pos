import type { Metadata } from "next";
import Link from "next/link";
import { FormAccion } from "@/components/form-accion";
import { Campo, Icono, Intro, Pildora, Tarjeta, TituloTarjeta, formatoCOP } from "@/components/ui";
import { guardarPreciosMetal } from "@/lib/acciones/inventario";
import { MATERIALES, type Material } from "@/lib/formato";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inventario" };

type Fila = { id: string; codigo: string; nombre: string; material: Material; kilataje: string | null; peso_gramos: number | null; precio: number; stock_minimo: number; activo: boolean; stock: { sede_id: string; cantidad: number }[] };

export default async function Inventario({ searchParams }: PageProps<"/inventario">) {
  const s = await exigirModulo("inventario");
  const { q = "", m = "", ver = "" } = (await searchParams) as Record<string, string>;
  const supabase = await crearClienteServidor();
  let consulta = supabase.from("productos").select("id, codigo, nombre, material, kilataje, peso_gramos, precio, stock_minimo, activo, stock(sede_id, cantidad)")
    .eq("activo", ver !== "inactivas").order("created_at", { ascending: false }).limit(300);
  if (q) consulta = consulta.or(`nombre.ilike.%${q.replace(/[%,()]/g, "")}%,codigo.ilike.%${q.replace(/[%,()]/g, "").toUpperCase()}%`);
  if (m && m in MATERIALES) consulta = consulta.eq("material", m);
  const [{ data }, { data: sedes }, { data: metal }] = await Promise.all([
    consulta,
    supabase.from("sedes").select("id, nombre").eq("activa", true).order("created_at"),
    supabase.from("precios_metal").select("clave, nombre, precio_gramo").order("orden"),
  ]);
  const filas = (data ?? []) as Fila[];
  const puedeEditar = ["superadmin", "admin"].includes(s.perfil.rol);
  const total = (f: Fila) => f.stock.reduce((a, x) => a + x.cantidad, 0);
  const valor = filas.reduce((a, f) => a + f.precio * total(f), 0);
  const bajos = filas.filter((f) => total(f) <= f.stock_minimo).length;

  return (
    <div className="flex flex-col gap-5">
      <Intro
        acciones={
          puedeEditar && (
            <>
              <Link href={`/etiquetas?ids=${filas.slice(0, 60).map((f) => f.id).join(",")}`} className="inline-flex h-[42px] items-center gap-2 rounded-full border border-ghost-border bg-ghost px-4 text-sm text-text no-underline">
                <Icono d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z" size={15} /> Etiquetas QR
              </Link>
              <Link href="/inventario/nuevo" className="inline-flex h-[42px] items-center gap-2 rounded-full bg-teal px-[18px] text-sm font-medium text-white no-underline">
                <Icono d="M12 5v14M5 12h14" size={15} /> Nueva pieza
              </Link>
            </>
          )
        }
      >
        Piezas con código QR y alfanumérico, stock por sede y traslados.
      </Intro>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        <section className="inv animate-bi flex flex-col gap-1 rounded-3xl p-5"><span className="text-xs text-inv-muted">Valor en vitrina</span><span className="texto-oro text-[28px] font-light">{formatoCOP(valor)}</span></section>
        <Tarjeta delay={0.06} className="gap-1"><span className="text-xs text-muted">Referencias</span><span className="text-[28px] font-light">{filas.length}</span></Tarjeta>
        <Tarjeta delay={0.12} className="gap-1"><span className="text-xs text-muted">Unidades</span><span className="text-[28px] font-light">{filas.reduce((a, f) => a + total(f), 0)}</span></Tarjeta>
        <Tarjeta delay={0.18} className="gap-1"><span className="text-xs text-muted">Stock bajo</span><span className="text-[28px] font-light">{bajos}</span></Tarjeta>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <Tarjeta delay={0.2} className="min-w-0 flex-[999_1_560px]">
          <form className="flex flex-wrap items-end gap-2" role="search">
            <label className="flex h-10 min-w-[200px] flex-1 items-center gap-2 rounded-full border border-borde bg-input px-4">
              <Icono d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" size={15} className="text-muted" />
              <input name="q" defaultValue={q} placeholder="Buscar por nombre o código (o escanea)" aria-label="Buscar" className="min-w-0 flex-1 border-0 bg-transparent text-sm text-text outline-none" />
            </label>
            <input type="hidden" name="m" value={m} />
          </form>
          <div className="flex flex-wrap gap-2">
            {[["", "Todo"], ...Object.entries(MATERIALES)].map(([k, n]) => (
              <Link key={k} href={`/inventario?m=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                className={`inline-flex h-9 items-center rounded-full border px-3.5 text-sm no-underline ${m === k ? "border-teal bg-teal text-white" : "border-ghost-border text-text"}`}>{n}</Link>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="py-2 font-normal">Pieza</th>
                  <th className="py-2 font-normal">Código</th>
                  {(sedes ?? []).map((sd) => <th key={sd.id} className="py-2 text-right font-normal">{sd.nombre}</th>)}
                  <th className="py-2 text-right font-normal">Precio</th>
                  <th className="py-2 text-right font-normal">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => {
                  const n = total(f);
                  return (
                    <tr key={f.id} className="border-t border-line">
                      <td className="py-2.5">
                        <Link href={`/inventario/${f.id}`} className="flex flex-col text-text no-underline">
                          <span className="font-medium">{f.nombre}</span>
                          <span className="text-xs text-muted">{MATERIALES[f.material]}{f.kilataje ? ` · ${f.kilataje}` : ""}{f.peso_gramos ? ` · ${String(f.peso_gramos).replace(".", ",")} g` : ""}</span>
                        </Link>
                      </td>
                      <td className="py-2.5 font-mono text-xs">{f.codigo}</td>
                      {(sedes ?? []).map((sd) => <td key={sd.id} className="py-2.5 text-right">{f.stock.find((x) => x.sede_id === sd.id)?.cantidad ?? 0}</td>)}
                      <td className="py-2.5 text-right">{formatoCOP(f.precio)}</td>
                      <td className="py-2.5 text-right">
                        <Pildora tono={n === 0 ? "bad" : n <= f.stock_minimo ? "warn" : "ok"}>{n === 0 ? "Agotado" : n === 1 ? "Última unidad" : n <= f.stock_minimo ? "Stock bajo" : "Disponible"}</Pildora>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filas.length === 0 && <p className="py-8 text-center text-sm text-muted">{q || m ? "No hay piezas con ese filtro." : "Aún no hay piezas. Crea la primera con “Nueva pieza”."}</p>}
          </div>
          <Link href={ver === "inactivas" ? "/inventario" : "/inventario?ver=inactivas"} className="self-start text-xs text-muted">{ver === "inactivas" ? "Ver piezas activas" : "Ver piezas inactivas"}</Link>
        </Tarjeta>

        <Tarjeta delay={0.26} className="flex-[1_1_280px]">
          <TituloTarjeta titulo="Metal hoy" sub="Precio por gramo · lo fija la superadministradora" />
          {s.perfil.rol === "superadmin" ? (
            <FormAccion accion={guardarPreciosMetal} boton="Actualizar precios" deshabilitado={!s.puedeEscribir}>
              {(metal ?? []).map((x) => <Campo key={x.clave} etiqueta={x.nombre} name={`precio_${x.clave}`} type="number" min="0" defaultValue={x.precio_gramo} />)}
            </FormAccion>
          ) : (
            (metal ?? []).map((x) => (
              <div key={x.clave} className="flex justify-between border-t border-line py-2.5"><span>{x.nombre}</span><span className="font-medium">{formatoCOP(x.precio_gramo)}/g</span></div>
            ))
          )}
        </Tarjeta>
      </div>
    </div>
  );
}
