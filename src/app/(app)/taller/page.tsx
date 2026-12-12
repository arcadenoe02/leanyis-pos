import type { Metadata } from "next";
import Link from "next/link";
import { SelectorSede } from "@/components/selector-sede";
import { Intro, Mensaje, Pildora, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha, type Tono } from "@/components/ui";
import { NuevaOrden } from "@/components/taller/nueva-orden";
import { ESTADO_TALLER, TIPOS_TALLER, hoyBogota, type TipoTaller } from "@/lib/formato";
import { sedeActiva } from "@/lib/sede-activa";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Taller" };

type Fila = {
  id: string; numero: string; tipo: TipoTaller; pieza: string; trabajo: string; estado: string; precio: number; fecha_promesa: string | null;
  created_at: string; clientes: { nombre: string } | null; pagos: { monto: number; anulado: boolean }[];
};

const FILTROS = [["abiertas", "Abiertas"], ["listas", "Listas para entregar"], ["atrasadas", "Atrasadas"], ["cerradas", "Entregadas"], ["todas", "Todas"]] as const;

export default async function Taller({ searchParams }: PageProps<"/taller">) {
  const s = await exigirModulo("taller");
  const { f = "abiertas", nueva } = (await searchParams) as Record<string, string>;
  const { actual, opciones, fija } = await sedeActiva(s);
  const supabase = await crearClienteServidor();
  const [{ data }, { data: caja }] = await Promise.all([
    supabase.from("ordenes_taller")
      .select("id, numero, tipo, pieza, trabajo, estado, precio, fecha_promesa, created_at, clientes(nombre), pagos(monto, anulado)")
      .order("created_at", { ascending: false }).limit(500),
    actual ? supabase.from("cajas").select("id").eq("sede_id", actual.id).is("cerrada_at", null).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const hoy = hoyBogota();
  const filas = ((data ?? []) as unknown as Fila[]).map((o) => {
    const pagado = o.pagos.filter((p) => !p.anulado).reduce((a, p) => a + p.monto, 0);
    const abierta = !["entregada", "cancelada"].includes(o.estado);
    const atrasada = abierta && o.estado !== "lista" && !!o.fecha_promesa && o.fecha_promesa < hoy;
    const [texto, tono]: [string, Tono] = atrasada ? ["Atrasada", "bad"] : [ESTADO_TALLER[o.estado].texto, ESTADO_TALLER[o.estado].tono];
    return { ...o, pagado, saldo: o.precio - pagado, abierta, atrasada, texto, tono };
  });
  const abiertas = filas.filter((x) => x.abierta);
  const visibles = filas.filter((x) =>
    f === "todas" ? true : f === "listas" ? x.estado === "lista" : f === "atrasadas" ? x.atrasada : f === "cerradas" ? !x.abierta : x.abierta);
  const stats = [
    { l: "En el taller", v: abiertas.filter((x) => x.estado !== "lista").length, n: `${abiertas.filter((x) => x.atrasada).length} atrasadas` },
    { l: "Listas para entregar", v: abiertas.filter((x) => x.estado === "lista").length, n: "Avísale al cliente" },
    { l: "Saldo por cobrar", v: formatoCOP(abiertas.reduce((a, x) => a + x.saldo, 0)), n: `${abiertas.length} órdenes abiertas` },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Intro acciones={<>
        {actual && <SelectorSede actual={actual.id} opciones={opciones} fija={fija} />}
        <Link href="/taller?nueva=1" className="inline-flex h-[42px] items-center rounded-full bg-teal px-[18px] text-sm font-medium text-white no-underline">Recibir trabajo</Link>
      </>}>
        Reparaciones, ajustes de talla, grabados, encargos y garantías.
      </Intro>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        {stats.map((x, i) => i === 2 ? (
          <section key={x.l} className="inv animate-bi flex flex-col gap-1 rounded-3xl p-5"><span className="text-xs text-inv-muted">{x.l}</span><span className="texto-oro text-[28px] font-light">{x.v}</span><span className="text-xs text-inv-muted">{x.n}</span></section>
        ) : (
          <Tarjeta key={x.l} delay={i * 0.06} className="gap-1"><span className="text-xs text-muted">{x.l}</span><span className="text-[28px] font-light">{x.v}</span><span className="text-xs text-muted">{x.n}</span></Tarjeta>
        ))}
      </div>

      {nueva && (actual ? (
        <Tarjeta delay={0.05}>
          <TituloTarjeta titulo={`Recibir trabajo · ${actual.nombre}`} sub="Se entrega un comprobante al cliente con el número de orden">
            <Link href="/taller" className="text-sm text-muted">Cerrar</Link>
          </TituloTarjeta>
          <NuevaOrden sedeId={actual.id} cajaAbierta={!!caja} deshabilitado={!s.puedeEscribir} />
        </Tarjeta>
      ) : <Mensaje tono="warn">No tienes una sede activa asignada.</Mensaje>)}

      <Tarjeta delay={0.15}>
        <div className="ns flex gap-2 overflow-x-auto">
          {FILTROS.map(([k, n]) => (
            <Link key={k} href={`/taller?f=${k}`} className={`inline-flex h-9 flex-none items-center rounded-full border px-3.5 text-sm no-underline ${f === k ? "border-teal bg-teal text-white" : "border-ghost-border text-text"}`}>{n}</Link>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="py-2 font-normal">Trabajo</th><th className="py-2 font-normal">Cliente</th><th className="py-2 text-right font-normal">Saldo</th><th className="py-2 text-right font-normal">Promesa</th><th className="py-2 text-right font-normal">Estado</th></tr></thead>
            <tbody>
              {visibles.map((x) => (
                <tr key={x.id} className="border-t border-line">
                  <td className="py-2.5"><Link href={`/taller/${x.id}`} className="flex flex-col text-text no-underline"><span className="font-medium">{TIPOS_TALLER[x.tipo]} · {x.pieza}</span><span className="text-xs text-muted"><span className="font-mono">{x.numero}</span> · {x.trabajo}</span></Link></td>
                  <td className="py-2.5">{x.clientes?.nombre ?? "—"}</td>
                  <td className="py-2.5 text-right font-medium">{formatoCOP(x.saldo)}</td>
                  <td className="py-2.5 text-right">{x.fecha_promesa ? formatoFecha(x.fecha_promesa) : "—"}</td>
                  <td className="py-2.5 text-right"><Pildora tono={x.tono}>{x.texto}</Pildora></td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibles.length === 0 && <p className="py-8 text-center text-sm text-muted">No hay órdenes en este filtro.</p>}
        </div>
      </Tarjeta>
    </div>
  );
}
