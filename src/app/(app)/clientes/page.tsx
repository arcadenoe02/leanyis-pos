import type { Metadata } from "next";
import Link from "next/link";
import { FormAccion } from "@/components/form-accion";
import { Campo, Intro, Pildora, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { guardarCliente } from "@/lib/acciones/clientes";
import { enlaceWhatsApp, nivelCliente } from "@/lib/formato";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Clientes" };

type Fila = {
  id: string; nombre: string; documento: string | null; telefono: string | null; fecha_nacimiento: string | null; puntos: number; acepta_mensajes: boolean;
};
type Resumen = { cliente_id: string; compras: number; total_historico: number; total_12m: number; ultima_compra: string | null };

const MES = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", month: "2-digit" }).format(new Date());

export default async function Clientes({ searchParams }: PageProps<"/clientes">) {
  const s = await exigirModulo("clientes");
  const { q = "", nuevo } = (await searchParams) as Record<string, string>;
  const supabase = await crearClienteServidor();
  const t = q.trim().replace(/[%,()]/g, "");
  let consulta = supabase.from("clientes").select("id, nombre, documento, telefono, fecha_nacimiento, puntos, acepta_mensajes").order("nombre").limit(300);
  if (t.length >= 2) consulta = consulta.or(`nombre.ilike.%${t}%,documento.ilike.${t}%,telefono.ilike.%${t}%`);
  const [{ data: clientes }, { data: resumen }, { data: emp }, { count: total }] = await Promise.all([
    consulta,
    supabase.from("clientes_resumen").select("cliente_id, compras, total_historico, total_12m, ultima_compra"),
    supabase.from("empresas").select("fidelizacion_activa, valor_punto, nivel_oro, nivel_esmeralda").eq("id", s.empresa.id).single(),
    supabase.from("clientes").select("id", { count: "exact", head: true }),
  ]);
  const porId = new Map(((resumen ?? []) as Resumen[]).map((r) => [r.cliente_id, r]));
  const oro = emp?.nivel_oro ?? 3000000, esm = emp?.nivel_esmeralda ?? 10000000;
  const filas = ((clientes ?? []) as Fila[]).map((c) => {
    const r = porId.get(c.id);
    return { ...c, r, nivel: nivelCliente(Number(r?.total_12m ?? 0), oro, esm) };
  });
  const todos = [...porId.values()];
  const mes = MES();
  const cumple = filas.filter((c) => c.fecha_nacimiento?.slice(5, 7) === mes)
    .sort((a, b) => a.fecha_nacimiento!.slice(8).localeCompare(b.fecha_nacimiento!.slice(8)));
  const puntosVigentes = filas.reduce((a, c) => a + c.puntos, 0);
  const nEsm = todos.filter((r) => Number(r.total_12m) >= esm).length;
  const nOro = todos.filter((r) => Number(r.total_12m) >= oro && Number(r.total_12m) < esm).length;
  const puedeEditar = s.perfil.rol !== "contador";

  return (
    <div className="flex flex-col gap-5">
      <Intro acciones={puedeEditar && <Link href="/clientes?nuevo=1" className="inline-flex h-[42px] items-center rounded-full bg-teal px-[18px] text-sm font-medium text-white no-underline">Nuevo cliente</Link>}>
        Clientes, historial de compras, puntos y niveles de fidelización.
      </Intro>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        <section className="inv animate-bi flex flex-col gap-1 rounded-3xl p-5">
          <span className="text-xs text-inv-muted">Clientes registrados</span>
          <span className="texto-oro text-[28px] font-light">{(total ?? 0).toLocaleString("es-CO")}</span>
          <span className="text-xs text-inv-muted">{nEsm} Esmeralda · {nOro} Oro</span>
        </section>
        <Tarjeta delay={0.06} className="gap-1">
          <span className="text-xs text-muted">Puntos por canjear</span>
          <span className="text-[28px] font-light">{puntosVigentes.toLocaleString("es-CO")}</span>
          <span className="text-xs text-muted">Equivalen a {formatoCOP(puntosVigentes * (emp?.valor_punto ?? 100))}</span>
        </Tarjeta>
        <Tarjeta delay={0.12} className="gap-1">
          <span className="text-xs text-muted">Cumpleaños este mes</span>
          <span className="text-[28px] font-light">{cumple.length}</span>
          <span className="text-xs text-muted">{emp?.fidelizacion_activa === false ? "Fidelización apagada" : "Salúdalos por WhatsApp"}</span>
        </Tarjeta>
      </div>

      {nuevo && puedeEditar && (
        <Tarjeta delay={0.05}>
          <TituloTarjeta titulo="Nuevo cliente" sub="Solo el nombre es obligatorio. Con la fecha de nacimiento aparece en cumpleaños.">
            <Link href="/clientes" className="text-sm text-muted">Cerrar</Link>
          </TituloTarjeta>
          <FormAccion accion={guardarCliente} boton="Crear cliente" deshabilitado={!s.puedeEscribir}>
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
              <Campo etiqueta="Nombre completo" name="nombre" required />
              <Campo etiqueta="Cédula o NIT" name="documento" inputMode="numeric" />
              <Campo etiqueta="Celular (WhatsApp)" name="telefono" inputMode="tel" />
              <Campo etiqueta="Correo" name="email" type="email" />
              <Campo etiqueta="Fecha de nacimiento" name="fecha_nacimiento" type="date" />
              <Campo etiqueta="Ciudad" name="ciudad" />
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="acepta_mensajes" defaultChecked /> Autoriza recibir mensajes (Ley 1581 de habeas data)</label>
          </FormAccion>
        </Tarjeta>
      )}

      {cumple.length > 0 && (
        <Tarjeta delay={0.16}>
          <TituloTarjeta titulo="Cumpleaños del mes" sub="Un saludo a tiempo trae ventas" />
          <div className="flex flex-wrap gap-2">
            {cumple.map((c) => (
              <span key={c.id} className="flex items-center gap-2 rounded-full border border-borde py-1 pl-3 pr-1 text-sm">
                <Link href={`/clientes/${c.id}`} className="text-text no-underline">{c.nombre.split(" ")[0]} · {Number(c.fecha_nacimiento!.slice(8))}</Link>
                {c.telefono && c.acepta_mensajes && (
                  <a href={enlaceWhatsApp(c.telefono, `¡Feliz cumpleaños, ${c.nombre.split(" ")[0]}! 🎉 En ${s.empresa.nombre} queremos celebrarlo contigo. Tienes ${c.puntos.toLocaleString("es-CO")} puntos para usar en tu próxima joya.`)}
                    target="_blank" rel="noreferrer" className="inline-flex h-7 items-center rounded-full bg-teal px-3 text-xs text-white no-underline">Saludar</a>
                )}
              </span>
            ))}
          </div>
        </Tarjeta>
      )}

      <Tarjeta delay={0.2}>
        <form className="flex gap-2" action="/clientes">
          <input name="q" defaultValue={q} placeholder="Buscar por nombre, cédula o celular" aria-label="Buscar cliente"
            className="h-11 min-w-0 flex-1 rounded-full border border-borde bg-input px-4 text-sm text-text outline-none focus:border-teal" />
        </form>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="py-2 font-normal">Cliente</th><th className="py-2 font-normal">Nivel</th><th className="py-2 text-right font-normal">Compras</th><th className="py-2 text-right font-normal">Total comprado</th><th className="py-2 text-right font-normal">Puntos</th><th className="py-2 text-right font-normal">Última visita</th></tr></thead>
            <tbody>
              {filas.map((c) => (
                <tr key={c.id} className="border-t border-line">
                  <td className="py-2.5"><Link href={`/clientes/${c.id}`} className="flex flex-col text-text no-underline"><span className="font-medium">{c.nombre}</span><span className="text-xs text-muted">{[c.documento, c.telefono].filter(Boolean).join(" · ") || "—"}</span></Link></td>
                  <td className="py-2.5"><Pildora tono={c.nivel.tono}>{c.nivel.nombre}</Pildora></td>
                  <td className="py-2.5 text-right">{c.r?.compras ?? 0}</td>
                  <td className="py-2.5 text-right">{formatoCOP(Number(c.r?.total_historico ?? 0))}</td>
                  <td className="py-2.5 text-right font-medium">{c.puntos.toLocaleString("es-CO")}</td>
                  <td className="py-2.5 text-right text-muted">{c.r?.ultima_compra ? formatoFecha(c.r.ultima_compra) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filas.length === 0 && <p className="py-8 text-center text-sm text-muted">{t ? "Ningún cliente coincide con la búsqueda." : "Aún no hay clientes. Se crean al vender o con “Nuevo cliente”."}</p>}
        </div>
      </Tarjeta>
    </div>
  );
}
