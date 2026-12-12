import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { FormAccion } from "@/components/form-accion";
import { Campo, Intro, Pildora, Tarjeta, TituloTarjeta, formatoCOP, formatoFecha, type Tono } from "@/components/ui";
import { cambiarEstadoDiseno, cambiarEstadoPedido, guardarPagosTienda, guardarTienda } from "@/lib/acciones/tienda";
import { enlaceWhatsApp, horaCorta } from "@/lib/formato";
import { exigirModulo } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";
import { llavesWompi } from "@/lib/tienda";

export const metadata: Metadata = { title: "Tienda en línea" };

type Pedido = {
  id: string; numero: string; nombre: string; telefono: string; email: string | null; ciudad: string | null; entrega: string; direccion: string | null;
  notas: string | null; total: number; estado: string; venta_numero: string | null; created_at: string; sedes: { nombre: string } | null;
  items: { codigo: string; nombre: string; precio: number; cantidad: number }[];
  forma_pago: string; pago_estado: string | null; pagado_at: string | null;
};
type Diseno = {
  id: string; numero: string; nombre: string; telefono: string; email: string | null; pieza: string; material: string | null; piedra: string | null;
  ocasion: string | null; presupuesto: string | null; fecha_deseada: string | null; talla: string | null; descripcion: string; imagenes: string[];
  estado: string; created_at: string;
};
const ESTADO_DISENO: Record<string, [string, Tono]> = {
  nuevo: ["Nuevo", "warn"], en_conversacion: ["En conversación", "neutro"], cotizado: ["Cotizado", "neutro"], aceptado: ["Aceptado", "ok"], descartado: ["Descartado", "bad"],
};
const PAGO: Record<string, [string, Tono]> = { aprobado: ["Pagado en línea", "ok"], pendiente: ["Pago pendiente", "warn"], rechazado: ["Pago rechazado", "bad"] };
const ESTADO: Record<string, [string, Tono]> = {
  nuevo: ["Nuevo", "warn"], contactado: ["Contactado", "neutro"], apartado: ["Apartado", "ok"], vendido: ["Vendido", "ok"], cancelado: ["Cancelado", "bad"],
};
const FILTROS = [["abiertos", "Por atender"], ["vendido", "Vendidos"], ["cancelado", "Cancelados"], ["todos", "Todos"]] as const;

export default async function Tienda({ searchParams }: PageProps<"/tienda">) {
  const s = await exigirModulo("tienda");
  const { f = "abiertos" } = (await searchParams) as Record<string, string>;
  const supabase = await crearClienteServidor();
  const [{ data: e }, { data: pedidos }, { count: publicadas }, { count: sinFoto }, { data: disenosBD }] = await Promise.all([
    supabase.from("empresas").select("slug, tienda_activa, tienda_mensaje, tienda_envios, tienda_mostrar_precios, tienda_pago_en_linea").eq("id", s.empresa.id).single(),
    supabase.from("pedidos_tienda").select("*, sedes(nombre)").order("created_at", { ascending: false }).limit(200),
    supabase.from("productos").select("id", { count: "exact", head: true }).eq("activo", true).eq("publicado_tienda", true),
    supabase.from("productos").select("id", { count: "exact", head: true }).eq("activo", true).eq("publicado_tienda", true).eq("fotos", "{}"),
    supabase.from("disenos_tienda").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  const disenos = (disenosBD ?? []) as Diseno[];
  // Imágenes de "Tu diseño": bucket privado, enlaces firmados por 1 hora (solo rutas de esta empresa)
  const rutas = disenos.flatMap((d) => d.imagenes).filter((r) => r.startsWith(`${s.empresa.id}/`));
  const firmadas = new Map<string, string>();
  if (rutas.length) {
    const { data } = await crearClienteAdmin().storage.from("disenos").createSignedUrls(rutas, 3600);
    for (const x of data ?? []) if (x.path && x.signedUrl) firmadas.set(x.path, x.signedUrl);
  }
  const llaves = s.perfil.rol === "superadmin" ? await llavesWompi(s.empresa.id) : null;
  const disenosAbiertos = disenos.filter((d) => ["nuevo", "en_conversacion", "cotizado"].includes(d.estado));
  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const url = `${origen}/t/${e?.slug}`;
  const lista = (pedidos ?? []) as unknown as Pedido[];
  const abiertos = lista.filter((p) => ["nuevo", "contactado", "apartado"].includes(p.estado));
  const visibles = f === "todos" ? lista : f === "abiertos" ? abiertos : lista.filter((p) => p.estado === f);
  const esAdmin = s.perfil.rol === "superadmin";

  return (
    <div className="flex flex-col gap-5">
      <Intro acciones={e?.tienda_activa && <a href={url} target="_blank" rel="noreferrer" className="bg-teal inline-flex h-[42px] items-center rounded-full px-[18px] text-sm font-medium text-white no-underline">Ver mi tienda</a>}>
        Catálogo público con tus piezas, pedidos en línea y asesoría por WhatsApp.
      </Intro>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        <section className="inv animate-bi flex flex-col gap-1 rounded-3xl p-5">
          <span className="text-xs text-inv-muted">Pedidos por atender</span>
          <span className="text-[28px] font-light">{abiertos.length}</span>
          <span className="text-xs text-inv-muted">{formatoCOP(abiertos.reduce((a, p) => a + p.total, 0))} en piezas</span>
        </section>
        <Tarjeta delay={0.06} className="gap-1">
          <span className="text-xs text-muted">Piezas publicadas</span>
          <span className="text-[28px] font-light">{publicadas ?? 0}</span>
          <span className="text-xs text-muted">{sinFoto ? `${sinFoto} sin foto` : "Todas con foto"}</span>
        </Tarjeta>
        <Tarjeta delay={0.09} className="gap-1">
          <span className="text-xs text-muted">Diseños por atender</span>
          <span className="text-[28px] font-light">{disenosAbiertos.length}</span>
          <span className="text-xs text-muted">{disenos.length} recibidos en total</span>
        </Tarjeta>
        <Tarjeta delay={0.12} className="gap-1">
          <span className="text-xs text-muted">Estado de la tienda</span>
          <span className="text-[28px] font-light">{e?.tienda_activa ? "Abierta" : "Cerrada"}</span>
          <span className="truncate text-xs text-muted">{e?.tienda_pago_en_linea ? "Cobra en línea con Wompi · " : ""}{url.replace(/^https?:\/\//, "")}</span>
        </Tarjeta>
      </div>

      <Tarjeta delay={0.16}>
        <TituloTarjeta titulo="Pedidos" sub="Escribe al cliente, confirma la pieza y registra la venta en Vender" />
        <div className="ns flex gap-2 overflow-x-auto">
          {FILTROS.map(([k, n]) => (
            <Link key={k} href={`/tienda?f=${k}`} className={`inline-flex h-9 flex-none items-center rounded-full border px-3.5 text-sm no-underline ${f === k ? "border-teal bg-teal text-white" : "border-ghost-border text-text"}`}>{n}</Link>
          ))}
        </div>
        {visibles.map((p) => {
          const nombre = p.nombre.split(" ")[0];
          const piezas = p.items.map((i) => `${i.nombre} (${i.codigo})${i.cantidad > 1 ? ` x${i.cantidad}` : ""}`).join(", ");
          const mensaje = `Hola ${nombre}, te escribimos de ${s.empresa.nombre} por tu pedido ${p.numero}: ${piezas}. ¡Gracias por elegirnos! Te confirmamos disponibilidad y te contamos cómo pagar${p.entrega === "envio" ? " y el envío" : ""}.`;
          return (
            <details key={p.id} className="border-t border-line py-3">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 text-sm">
                <span className="flex flex-col"><span className="font-medium">{p.numero} · {p.nombre}</span><span className="text-xs text-muted">{formatoFecha(p.created_at)} {horaCorta(p.created_at)} · {p.entrega === "envio" ? `Envío a ${p.ciudad ?? "—"}` : `Recoge en ${p.sedes?.nombre ?? "tienda"}`}</span></span>
                <span className="flex items-center gap-3">{p.pago_estado && <Pildora tono={PAGO[p.pago_estado][1]}>{PAGO[p.pago_estado][0]}</Pildora>}<Pildora tono={ESTADO[p.estado][1]}>{ESTADO[p.estado][0]}</Pildora><span className="font-medium">{formatoCOP(p.total)}</span></span>
              </summary>
              <div className="flex flex-col gap-3 pt-3 text-sm">
                {p.items.map((i) => <div key={i.codigo} className="flex justify-between"><span>{i.nombre} <span className="font-mono text-xs text-muted">{i.codigo}</span>{i.cantidad > 1 ? ` x${i.cantidad}` : ""}</span><span>{formatoCOP(i.precio * i.cantidad)}</span></div>)}
                <span className="text-muted">Cel. {p.telefono}{p.email ? ` · ${p.email}` : ""}{p.direccion ? ` · ${p.direccion}` : ""}</span>
                {p.notas && <span className="text-muted">Nota: {p.notas}</span>}
                {p.venta_numero && <span>Venta: <b>{p.venta_numero}</b></span>}
                <div className="flex flex-wrap items-end gap-3">
                  <a href={enlaceWhatsApp(p.telefono, mensaje)} target="_blank" rel="noreferrer" className="bg-teal inline-flex h-10 items-center rounded-full px-4 text-white no-underline">Escribir por WhatsApp</a>
                  <Link href="/vender" className="inline-flex h-10 items-center rounded-full border border-ghost-border px-4 text-text no-underline">Ir a Vender</Link>
                </div>
                {["nuevo", "contactado", "apartado"].includes(p.estado) && (
                  <div className="flex flex-wrap gap-3">
                    {p.estado === "nuevo" && (
                      <FormAccion accion={cambiarEstadoPedido} boton="Marcar contactado" variante="fantasma" deshabilitado={!s.puedeEscribir}>
                        <input type="hidden" name="pedido_id" value={p.id} /><input type="hidden" name="estado" value="contactado" />
                      </FormAccion>
                    )}
                    <FormAccion accion={cambiarEstadoPedido} boton="Marcar vendido" deshabilitado={!s.puedeEscribir} className="flex-1">
                      <input type="hidden" name="pedido_id" value={p.id} /><input type="hidden" name="estado" value="vendido" />
                      <Campo etiqueta="Número de la venta o separe (opcional)" name="venta_numero" placeholder="V-000123" />
                    </FormAccion>
                    <FormAccion accion={cambiarEstadoPedido} boton="Cancelar" variante="peligro" deshabilitado={!s.puedeEscribir}>
                      <input type="hidden" name="pedido_id" value={p.id} /><input type="hidden" name="estado" value="cancelado" />
                    </FormAccion>
                  </div>
                )}
              </div>
            </details>
          );
        })}
        {visibles.length === 0 && <p className="m-0 py-6 text-center text-sm text-muted">{e?.tienda_activa ? "No hay pedidos en este filtro." : "Abre la tienda para empezar a recibir pedidos."}</p>}
      </Tarjeta>

      <Tarjeta delay={0.19}>
        <TituloTarjeta titulo="Tu diseño · ideas de clientes" sub="Joyas personalizadas que piden desde la tienda. Escribe, cotiza y lleva la orden a Taller." />
        {disenos.map((d) => {
          const nombre = d.nombre.split(" ")[0];
          const mensaje = `Hola ${nombre}, te escribimos de ${s.empresa.nombre} por tu diseño ${d.numero} (${d.pieza.toLowerCase()}). ¡Nos encantó tu idea! Te contamos la propuesta:`;
          const ficha = [d.pieza, d.ocasion, d.material, d.piedra, d.talla && `talla ${d.talla}`, d.presupuesto, d.fecha_deseada && `para el ${formatoFecha(d.fecha_deseada)}`].filter(Boolean).join(" · ");
          return (
            <details key={d.id} className="border-t border-line py-3">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 text-sm">
                <span className="flex flex-col"><span className="font-medium">{d.numero} · {d.nombre}</span><span className="text-xs text-muted">{formatoFecha(d.created_at)} {horaCorta(d.created_at)} · {ficha}</span></span>
                <span className="flex items-center gap-3">{d.imagenes.length > 0 && <span className="text-xs text-muted">{d.imagenes.length} img</span>}<Pildora tono={ESTADO_DISENO[d.estado][1]}>{ESTADO_DISENO[d.estado][0]}</Pildora></span>
              </summary>
              <div className="flex flex-col gap-3 pt-3 text-sm">
                <p className="m-0 whitespace-pre-wrap">{d.descripcion}</p>
                {d.imagenes.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {d.imagenes.map((r) => firmadas.get(r) && (
                      <a key={r} href={firmadas.get(r)} target="_blank" rel="noreferrer" className="size-28 overflow-hidden rounded-2xl border border-borde">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={firmadas.get(r)} alt="Referencia del cliente" className="size-full object-cover" />
                      </a>
                    ))}
                  </div>
                )}
                <span className="text-muted">Cel. {d.telefono}{d.email ? ` · ${d.email}` : ""}</span>
                <div className="flex flex-wrap items-center gap-3">
                  <a href={enlaceWhatsApp(d.telefono, mensaje)} target="_blank" rel="noreferrer" className="bg-teal inline-flex h-10 items-center rounded-full px-4 text-white no-underline">Escribir por WhatsApp</a>
                  <Link href="/taller?nueva=1" className="inline-flex h-10 items-center rounded-full border border-ghost-border px-4 text-text no-underline">Crear orden de taller</Link>
                </div>
                {!["aceptado", "descartado"].includes(d.estado) && (
                  <div className="flex flex-wrap gap-2">
                    {([["en_conversacion", "En conversación"], ["cotizado", "Cotizado"], ["aceptado", "Aceptado"], ["descartado", "Descartar"]] as const).filter(([k]) => k !== d.estado).map(([k, n]) => (
                      <FormAccion key={k} accion={cambiarEstadoDiseno} boton={n} variante={k === "descartado" ? "peligro" : k === "aceptado" ? undefined : "fantasma"} deshabilitado={!s.puedeEscribir}>
                        <input type="hidden" name="diseno_id" value={d.id} /><input type="hidden" name="estado" value={k} />
                      </FormAccion>
                    ))}
                  </div>
                )}
              </div>
            </details>
          );
        })}
        {disenos.length === 0 && <p className="m-0 py-6 text-center text-sm text-muted">Aún no llegan ideas. Los clientes las envían desde “Tu diseño” en la tienda.</p>}
      </Tarjeta>

      {esAdmin && (
        <Tarjeta delay={0.22}>
          <TituloTarjeta titulo="Configuración de la tienda" sub="Para publicar una pieza, ábrela en Inventario, súbele fotos y marca “Publicar en la tienda en línea”." />
          <FormAccion accion={guardarTienda} boton="Guardar" deshabilitado={!s.puedeEscribir}>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tienda_activa" defaultChecked={e?.tienda_activa} className="size-4 accent-[var(--teal)]" /> Tienda abierta al público</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tienda_mostrar_precios" defaultChecked={e?.tienda_mostrar_precios ?? true} className="size-4 accent-[var(--teal)]" /> Mostrar precios</label>
            <Campo etiqueta="Frase de bienvenida" name="tienda_mensaje" maxLength={200} defaultValue={e?.tienda_mensaje ?? ""} placeholder="Joyas en oro 18k y esmeraldas colombianas" />
            <Campo etiqueta="Condiciones de envío" name="tienda_envios" maxLength={400} defaultValue={e?.tienda_envios ?? ""} placeholder="Envíos asegurados a todo Colombia en 2 a 4 días hábiles." />
            <p className="m-0 text-xs text-muted">El botón de asesoría usa el WhatsApp de la empresa (Ajustes) o el de la primera sede que lo tenga.</p>
          </FormAccion>
        </Tarjeta>
      )}

      {esAdmin && (
        <Tarjeta delay={0.25}>
          <TituloTarjeta titulo="Pago en línea con Wompi" sub="El dinero llega directo a la cuenta Wompi de tu joyería. Las llaves están en el dashboard de Wompi › Desarrolladores." />
          <FormAccion accion={guardarPagosTienda} boton="Guardar pagos" deshabilitado={!s.puedeEscribir}>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tienda_pago_en_linea" defaultChecked={e?.tienda_pago_en_linea} className="size-4 accent-[var(--teal)]" /> Cobrar en línea en la tienda (tarjeta, PSE, Nequi, Bancolombia)</label>
            <Campo etiqueta="Llave pública" name="llave_publica" defaultValue={llaves?.llave_publica ?? ""} placeholder="pub_prod_…" autoComplete="off" />
            <Campo etiqueta="Secreto de integridad" name="secreto_integridad" type="password" autoComplete="off" placeholder={llaves ? "Guardado · déjalo vacío para conservarlo" : "prod_integrity_…"} />
            <Campo etiqueta="Secreto de eventos" name="secreto_eventos" type="password" autoComplete="off" placeholder={llaves ? "Guardado · déjalo vacío para conservarlo" : "prod_events_…"} />
            <div className="flex flex-col gap-1 rounded-2xl bg-chip px-4 py-3 text-xs">
              <span className="text-muted">En Wompi › Desarrolladores › “URL de eventos”, pega esta dirección:</span>
              <code className="break-all text-text">{`${origen}/api/webhooks/wompi/tienda/${e?.slug}`}</code>
            </div>
            <p className="m-0 text-xs text-muted">Puedes probar primero con las llaves de pruebas (pub_test_…). Wompi cobra su comisión por transacción directamente a tu cuenta.</p>
          </FormAccion>
        </Tarjeta>
      )}
    </div>
  );
}
