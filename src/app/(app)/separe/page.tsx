import type { Metadata } from "next";
import Link from "next/link";
import { Intro, Pildora, Tarjeta, formatoCOP, formatoFecha, type Tono } from "@/components/ui";
import { enlaceWhatsApp, fechaEnDias, hoyBogota } from "@/lib/formato";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Separe" };

type Fila = {
  id: string; numero: string; total: number; estado: string; vence_el: string; entregado_at: string | null; created_at: string;
  clientes: { nombre: string; telefono: string | null } | null; venta_items: { descripcion: string }[]; pagos: { monto: number; anulado: boolean }[];
};

const FILTROS = [["activos", "Activos"], ["por_vencer", "Por vencer"], ["vencidos", "Vencidos"], ["por_entregar", "Por entregar"], ["todos", "Todos"]] as const;

export default async function Separe({ searchParams }: PageProps<"/separe">) {
  const sesion = await exigirModulo("separe");
  const { f = "activos" } = (await searchParams) as Record<string, string>;
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("ventas")
    .select("id, numero, total, estado, vence_el, entregado_at, created_at, clientes(nombre, telefono), venta_items(descripcion), pagos(monto, anulado)")
    .eq("tipo", "separe").order("vence_el").limit(500);
  const hoy = hoyBogota();
  const en7 = fechaEnDias(7);
  const filas = ((data ?? []) as unknown as Fila[]).map((v) => {
    const pagado = v.pagos.filter((p) => !p.anulado).reduce((a, p) => a + p.monto, 0);
    const activo = v.estado === "separe_activo";
    const vencido = activo && v.vence_el < hoy;
    const porVencer = activo && !vencido && v.vence_el <= en7;
    const porEntregar = v.estado === "separe_completado" && !v.entregado_at;
    const [texto, tono]: [string, Tono] = vencido ? ["Vencido", "bad"] : porVencer ? ["Por vencer", "warn"] : activo ? ["Al día", "ok"]
      : porEntregar ? ["Pagado, por entregar", "ok"] : v.estado === "separe_cancelado" ? ["Cancelado", "neutro"] : ["Entregado", "neutro"];
    return { ...v, pagado, saldo: v.total - pagado, activo, vencido, porVencer, porEntregar, texto, tono };
  });
  const activos = filas.filter((x) => x.activo);
  const suma = (xs: typeof filas) => xs.reduce((a, x) => a + x.saldo, 0);
  // Recordatorios de hoy: vencidos y los que vencen en 3 días, con mensaje listo para WhatsApp
  const en3 = fechaEnDias(3);
  const recordar = activos.filter((x) => x.clientes?.telefono && x.vence_el <= en3).slice(0, 12).map((x) => {
    const nombre = x.clientes!.nombre.split(" ")[0];
    const saldo = "$" + x.saldo.toLocaleString("es-CO");
    const texto = x.vencido
      ? `Hola ${nombre}, te escribimos de ${sesion.empresa.nombre}. Tu plan separe ${x.numero} venció y tiene un saldo de ${saldo}. ¿Te ayudamos a completarlo?`
      : `Hola ${nombre}, te escribimos de ${sesion.empresa.nombre}. Tu plan separe ${x.numero} vence el ${formatoFecha(x.vence_el)} y el saldo es ${saldo}. ¡Tu joya te espera!`;
    return { ...x, enlace: enlaceWhatsApp(x.clientes!.telefono, texto) };
  });
  const visibles = filas.filter((x) =>
    f === "todos" ? true : f === "vencidos" ? x.vencido : f === "por_vencer" ? x.porVencer : f === "por_entregar" ? x.porEntregar : x.activo);
  const stats = [
    { l: "Al día", v: suma(activos.filter((x) => !x.vencido && !x.porVencer)), n: `${activos.filter((x) => !x.vencido && !x.porVencer).length} planes` },
    { l: "Por vencer", v: suma(activos.filter((x) => x.porVencer)), n: `${activos.filter((x) => x.porVencer).length} esta semana` },
    { l: "Vencidos", v: suma(activos.filter((x) => x.vencido)), n: `${activos.filter((x) => x.vencido).length} sin completar` },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Intro acciones={<Link href="/vender" className="inline-flex h-[42px] items-center rounded-full bg-teal px-[18px] text-sm font-medium text-white no-underline">Nuevo separe</Link>}>
        Planes separe con abonos, vencimientos y recordatorios por WhatsApp. Saldos por cobrar:
      </Intro>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        {stats.map((x, i) => i === 0 ? (
          <section key={x.l} className="inv animate-bi flex flex-col gap-1 rounded-3xl p-5"><span className="text-xs text-inv-muted">{x.l}</span><span className="texto-oro text-[28px] font-light">{formatoCOP(x.v)}</span><span className="text-xs text-inv-muted">{x.n}</span></section>
        ) : (
          <Tarjeta key={x.l} delay={i * 0.06} className="gap-1"><span className="text-xs text-muted">{x.l}</span><span className="text-[28px] font-light">{formatoCOP(x.v)}</span><span className="text-xs text-muted">{x.n}</span></Tarjeta>
        ))}
      </div>
      {recordar.length > 0 && (
        <Tarjeta delay={0.12}>
          <div className="flex flex-col gap-0.5"><span className="text-base font-medium">Recordatorios de hoy</span><span className="text-xs text-muted">Separes vencidos o que vencen en 3 días. Un toque abre WhatsApp con el mensaje listo.</span></div>
          <div className="flex flex-wrap gap-2">
            {recordar.map((x) => (
              <a key={x.id} href={x.enlace} target="_blank" rel="noreferrer" className={`flex items-center gap-2 rounded-full border py-1.5 pl-3 pr-1.5 text-sm text-text no-underline ${x.vencido ? "border-bad-fg/40" : "border-borde"}`}>
                {x.clientes!.nombre.split(" ")[0]} · {x.numero}
                <span className="bg-teal rounded-full px-2.5 py-1 text-xs text-white">Recordar</span>
              </a>
            ))}
          </div>
        </Tarjeta>
      )}
      <Tarjeta delay={0.15}>
        <div className="ns flex gap-2 overflow-x-auto">
          {FILTROS.map(([k, n]) => (
            <Link key={k} href={`/separe?f=${k}`} className={`inline-flex h-9 flex-none items-center rounded-full border px-3.5 text-sm no-underline ${f === k ? "border-teal bg-teal text-white" : "border-ghost-border text-text"}`}>{n}</Link>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="py-2 font-normal">Plan</th><th className="py-2 font-normal">Cliente</th><th className="py-2 text-right font-normal">Abonado</th><th className="py-2 text-right font-normal">Saldo</th><th className="py-2 text-right font-normal">Vence</th><th className="py-2 text-right font-normal">Estado</th></tr></thead>
            <tbody>
              {visibles.map((x) => (
                <tr key={x.id} className="border-t border-line">
                  <td className="py-2.5"><Link href={`/separe/${x.id}`} className="flex flex-col text-text no-underline"><span className="font-medium">{x.venta_items.map((i) => i.descripcion).join(", ")}</span><span className="font-mono text-xs text-muted">{x.numero}</span></Link></td>
                  <td className="py-2.5">{x.clientes?.nombre ?? "—"}</td>
                  <td className="py-2.5 text-right">{formatoCOP(x.pagado)}</td>
                  <td className="py-2.5 text-right font-medium">{formatoCOP(x.saldo)}</td>
                  <td className="py-2.5 text-right">{formatoFecha(x.vence_el)}</td>
                  <td className="py-2.5 text-right"><Pildora tono={x.tono}>{x.texto}</Pildora></td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibles.length === 0 && <p className="py-8 text-center text-sm text-muted">No hay planes separe en este filtro.</p>}
        </div>
      </Tarjeta>
    </div>
  );
}
