import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormAccion } from "@/components/form-accion";
import { Campo, Pildora, Selector, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha } from "@/components/ui";
import { ajustarPuntos, guardarCliente } from "@/lib/acciones/clientes";
import { ESTADO_TALLER, ESTADO_VENTA, TIPOS_TALLER, enlaceWhatsApp, nivelCliente, type TipoTaller } from "@/lib/formato";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Cliente" };

const TIPO_MOV: Record<string, string> = { compra: "Compra", canje: "Canje", reverso: "Anulación", devolucion_canje: "Devolución de canje", ajuste: "Ajuste" };

export default async function FichaCliente({ params }: PageProps<"/clientes/[id]">) {
  const s = await exigirModulo("clientes");
  const { id } = await params;
  const supabase = await crearClienteServidor();
  const [{ data: c }, { data: r }, { data: ventas }, { data: movs }, { data: ordenes }, { data: emp }] = await Promise.all([
    supabase.from("clientes").select("*").eq("id", id).maybeSingle(),
    supabase.from("clientes_resumen").select("*").eq("cliente_id", id).maybeSingle(),
    supabase.from("ventas").select("id, numero, tipo, estado, total, created_at, venta_items(descripcion)").eq("cliente_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("movimientos_puntos").select("id, tipo, puntos, nota, created_at").eq("cliente_id", id).order("created_at", { ascending: false }).limit(30),
    supabase.from("ordenes_taller").select("id, numero, tipo, pieza, estado, created_at").eq("cliente_id", id).order("created_at", { ascending: false }).limit(30),
    supabase.from("empresas").select("valor_punto, puntos_cada, nivel_oro, nivel_esmeralda").eq("id", s.empresa.id).single(),
  ]);
  if (!c) notFound();
  const oro = emp?.nivel_oro ?? 3000000, esm = emp?.nivel_esmeralda ?? 10000000;
  const t12 = Number(r?.total_12m ?? 0);
  const nivel = nivelCliente(t12, oro, esm);
  const meta = nivel.id === "plata" ? oro : nivel.id === "oro" ? esm : null;
  const pct = meta ? Math.min(100, Math.round((t12 / meta) * 100)) : 100;
  const valor = c.puntos * (emp?.valor_punto ?? 100);
  const esAdmin = ["superadmin", "admin"].includes(s.perfil.rol);
  const nombre = c.nombre.split(" ")[0];
  const saludo = `Hola ${nombre}, te escribimos de ${s.empresa.nombre}. Tienes ${c.puntos.toLocaleString("es-CO")} puntos (${formatoCOP(valor)}) para usar en tu próxima joya. ¡Te esperamos!`;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/clientes" className="self-start text-sm text-muted">← Todos los clientes</Link>
      <div className="flex flex-wrap items-start gap-4">
        <section className="inv animate-bi flex flex-[1_1_300px] flex-col gap-3 rounded-3xl p-5">
          <span className="flex items-start justify-between gap-2">
            <span className="flex flex-col"><span className="text-lg font-medium">{c.nombre}</span><span className="text-xs text-inv-muted">{[c.tipo_documento + " " + (c.documento ?? "—"), c.telefono].filter(Boolean).join(" · ")}</span></span>
            <span className="anillo-oro rounded-full px-3 py-1 text-xs">Nivel {nivel.nombre}</span>
          </span>
          <span className="texto-oro text-[34px] font-light">{c.puntos.toLocaleString("es-CO")}<span className="text-sm text-inv-muted"> puntos · {formatoCOP(valor)}</span></span>
          {meta ? (
            <>
              <div className="h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance al siguiente nivel">
                <div className="h-full rounded-full bg-teal" style={{ width: `${pct}%` }} />
              </div>
              <span className="text-xs text-inv-muted">{formatoCOP(t12)} en 12 meses · le faltan {formatoCOP(meta - t12)} para nivel {nivel.id === "plata" ? "Oro" : "Esmeralda"}</span>
            </>
          ) : <span className="text-xs text-inv-muted">{formatoCOP(t12)} en 12 meses · nivel más alto</span>}
          <span className="text-xs text-inv-muted">{r?.compras ?? 0} compras · {formatoCOP(Number(r?.total_historico ?? 0))} en total · gana 1 punto por cada {formatoCOP(emp?.puntos_cada ?? 10000)}</span>
          {c.telefono && c.acepta_mensajes && (
            <a href={enlaceWhatsApp(c.telefono, saludo)} target="_blank" rel="noreferrer" className="inline-flex h-10 self-start items-center rounded-full bg-teal px-4 text-sm text-white no-underline">Escribir por WhatsApp</a>
          )}
        </section>

        <Tarjeta delay={0.08} className="flex-[1_1_360px]">
          <TituloTarjeta titulo="Datos del cliente" />
          <FormAccion accion={guardarCliente} boton="Guardar" deshabilitado={!s.puedeEscribir}>
            <input type="hidden" name="id" value={c.id} />
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Nombre completo" name="nombre" defaultValue={c.nombre} required className="col-span-2" />
              <Selector etiqueta="Tipo de documento" name="tipo_documento" defaultValue={c.tipo_documento}>
                {["CC", "CE", "NIT", "PAS", "TI", "PPT"].map((t) => <option key={t}>{t}</option>)}
              </Selector>
              <Campo etiqueta="Documento" name="documento" defaultValue={c.documento ?? ""} />
              <Campo etiqueta="Celular" name="telefono" defaultValue={c.telefono ?? ""} />
              <Campo etiqueta="Correo (factura electrónica)" name="email" type="email" defaultValue={c.email ?? ""} />
              <Campo etiqueta="Fecha de nacimiento" name="fecha_nacimiento" type="date" defaultValue={c.fecha_nacimiento ?? ""} />
              <Campo etiqueta="Talla de anillo" name="talla_anillo" defaultValue={c.talla_anillo ?? ""} />
              <Campo etiqueta="Ciudad" name="ciudad" defaultValue={c.ciudad ?? ""} />
              <Campo etiqueta="Dirección" name="direccion" defaultValue={c.direccion ?? ""} />
              <Campo etiqueta="Notas (gustos, piezas que le interesan)" name="notas" defaultValue={c.notas ?? ""} className="col-span-2" />
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="acepta_mensajes" defaultChecked={c.acepta_mensajes} /> Autoriza recibir mensajes (habeas data)</label>
          </FormAccion>
        </Tarjeta>
      </div>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <Tarjeta delay={0.14}>
          <TituloTarjeta titulo="Compras" sub={`${(ventas ?? []).length} registros`} />
          {(ventas ?? []).map((v) => (
            <Link key={v.id} href={v.tipo === "separe" ? `/separe/${v.id}` : `/recibo/${v.id}`} className="flex justify-between gap-3 border-t border-line py-2.5 text-sm text-text no-underline">
              <span className="flex min-w-0 flex-col"><span className="truncate font-medium">{(v.venta_items as { descripcion: string }[]).map((i) => i.descripcion).join(", ")}</span><span className="text-xs text-muted">{v.numero} · {formatoFecha(v.created_at)}</span></span>
              <span className="flex flex-col items-end gap-1"><span>{formatoCOP(v.total)}</span><Pildora tono={ESTADO_VENTA[v.estado]?.tono}>{ESTADO_VENTA[v.estado]?.texto ?? v.estado}</Pildora></span>
            </Link>
          ))}
          {(ventas ?? []).length === 0 && <p className="m-0 text-sm text-muted">Aún no tiene compras.</p>}
        </Tarjeta>

        <Tarjeta delay={0.2}>
          <TituloTarjeta titulo="Puntos" sub="Se ganan al pagar y se canjean como medio de pago" />
          {(movs ?? []).map((m) => (
            <div key={m.id} className="flex justify-between border-t border-line py-2.5 text-sm">
              <span className="flex flex-col"><span>{TIPO_MOV[m.tipo] ?? m.tipo}{m.nota ? ` · ${m.nota}` : ""}</span><span className="text-xs text-muted">{formatoFecha(m.created_at)}</span></span>
              <Pildora tono={m.puntos > 0 ? "ok" : "neutro"}>{m.puntos > 0 ? "+" : ""}{m.puntos.toLocaleString("es-CO")}</Pildora>
            </div>
          ))}
          {(movs ?? []).length === 0 && <p className="m-0 text-sm text-muted">Sin movimientos de puntos.</p>}
          {esAdmin && (
            <FormAccion accion={ajustarPuntos} boton="Ajustar puntos" deshabilitado={!s.puedeEscribir}>
              <input type="hidden" name="cliente_id" value={c.id} />
              <div className="grid grid-cols-[120px_1fr] gap-3">
                <Campo etiqueta="Puntos (+ o −)" name="puntos" type="number" required />
                <Campo etiqueta="Motivo" name="nota" required placeholder="Regalo de cumpleaños, corrección…" />
              </div>
            </FormAccion>
          )}
        </Tarjeta>

        <Tarjeta delay={0.26}>
          <TituloTarjeta titulo="Taller" sub="Reparaciones y encargos" />
          {(ordenes ?? []).map((o) => (
            <Link key={o.id} href={`/taller/${o.id}`} className="flex justify-between gap-3 border-t border-line py-2.5 text-sm text-text no-underline">
              <span className="flex min-w-0 flex-col"><span className="truncate font-medium">{TIPOS_TALLER[o.tipo as TipoTaller]} · {o.pieza}</span><span className="text-xs text-muted">{o.numero} · {formatoFecha(o.created_at)}</span></span>
              <Pildora tono={ESTADO_TALLER[o.estado]?.tono}>{ESTADO_TALLER[o.estado]?.texto}</Pildora>
            </Link>
          ))}
          {(ordenes ?? []).length === 0 && <p className="m-0 text-sm text-muted">Sin trabajos de taller.</p>}
        </Tarjeta>
      </div>
    </div>
  );
}
