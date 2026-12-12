"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { enviarPedido } from "@/lib/acciones/tienda";

export type ItemCarrito = { id: string; codigo: string; nombre: string; precio: number; foto: string | null; disponible: number; cantidad: number };
export type PiezaDeseo = { id: string; codigo: string; nombre: string; precio: number; foto: string | null };
type Ctx = {
  items: ItemCarrito[]; abierto: boolean; setAbierto: (v: boolean) => void;
  deseos: PiezaDeseo[]; alternarDeseo: (p: PiezaDeseo) => void;
  agregar: (i: Omit<ItemCarrito, "cantidad">) => void; cambiar: (id: string, cantidad: number) => void; vaciar: () => void;
};
const Contexto = createContext<Ctx | null>(null);
export const useCarrito = () => useContext(Contexto)!;

const cop = (v: number) => "$" + Math.round(v).toLocaleString("es-CO");
const suscribirse = () => () => {};

export function CarritoProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const clave = `carrito:${slug}`;
  // El carrito vive en este navegador. En el servidor arranca vacío; el contador se muestra solo ya montado.
  const [items, setItems] = useState<ItemCarrito[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem(clave) ?? "[]"); } catch { return []; }
  });
  const [deseos, setDeseos] = useState<PiezaDeseo[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem(`deseos:${slug}`) ?? "[]"); } catch { return []; }
  });
  const [abierto, setAbierto] = useState(false);
  useEffect(() => { localStorage.setItem(clave, JSON.stringify(items)); }, [items, clave]);
  useEffect(() => { localStorage.setItem(`deseos:${slug}`, JSON.stringify(deseos)); }, [deseos, slug]);
  const alternarDeseo: Ctx["alternarDeseo"] = (p) =>
    setDeseos((xs) => (xs.some((x) => x.id === p.id) ? xs.filter((x) => x.id !== p.id) : [p, ...xs].slice(0, 30)));
  const agregar: Ctx["agregar"] = (i) => {
    setItems((xs) => {
      const e = xs.find((x) => x.id === i.id);
      if (e) return xs.map((x) => (x.id === i.id ? { ...x, cantidad: Math.min(x.cantidad + 1, Math.min(i.disponible, 5)) } : x));
      return xs.length >= 10 ? xs : [...xs, { ...i, cantidad: 1 }];
    });
    setAbierto(true);
  };
  const cambiar: Ctx["cambiar"] = (id, c) => setItems((xs) => (c <= 0 ? xs.filter((x) => x.id !== id) : xs.map((x) => (x.id === id ? { ...x, cantidad: Math.min(c, Math.min(x.disponible, 5)) } : x))));
  return <Contexto.Provider value={{ items, abierto, setAbierto, deseos, alternarDeseo, agregar, cambiar, vaciar: () => setItems([]) }}>{children}</Contexto.Provider>;
}

export function BotonCarrito() {
  const { items, setAbierto } = useCarrito();
  const montado = useSyncExternalStore(suscribirse, () => true, () => false);
  const n = items.reduce((a, i) => a + i.cantidad, 0);
  return (
    <button type="button" onClick={() => setAbierto(true)} aria-label={`Ver pedido (${n} piezas)`}
      className="relative flex h-10 items-center gap-2 rounded-full border-0 bg-icon-btn px-4 text-sm text-text">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2" /></svg>
      Mi pedido
      {montado && n > 0 && <span className="bg-teal absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full text-[11px] font-medium text-white">{n}</span>}
    </button>
  );
}

/** Corazón para guardar la pieza en la lista de deseos (vive en este navegador). */
export function BotonDeseo({ pieza, className = "" }: { pieza: PiezaDeseo; className?: string }) {
  const { deseos, alternarDeseo } = useCarrito();
  const montado = useSyncExternalStore(suscribirse, () => true, () => false);
  const activo = montado && deseos.some((d) => d.id === pieza.id);
  return (
    <button type="button" onClick={() => alternarDeseo(pieza)} aria-pressed={activo} aria-label={activo ? "Quitar de mis deseos" : "Guardar en mis deseos"}
      style={activo ? { color: "#e0566b" } : undefined}
      className={`flex size-10 flex-none items-center justify-center rounded-full border border-ghost-border bg-transparent text-inherit transition-transform active:scale-90 ${className}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill={activo ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
      </svg>
    </button>
  );
}

export function EnlaceDeseos({ slug }: { slug: string }) {
  const { deseos } = useCarrito();
  const montado = useSyncExternalStore(suscribirse, () => true, () => false);
  const n = montado ? deseos.length : 0;
  return (
    <a href={`/t/${slug}/deseos`} aria-label={`Mis deseos (${n})`} className="relative flex size-10 items-center justify-center rounded-full bg-icon-btn text-text no-underline">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
      {n > 0 && <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-av text-[11px] font-medium text-av-text">{n}</span>}
    </a>
  );
}

export function BotonAgregar({ pieza, className = "" }: { pieza: Omit<ItemCarrito, "cantidad">; className?: string }) {
  const { agregar } = useCarrito();
  if (pieza.disponible <= 0) return <span className={`inline-flex h-11 items-center justify-center rounded-full bg-chip px-5 text-sm text-muted ${className}`}>Agotada · pregunta por encargo</span>;
  return <button type="button" onClick={() => agregar(pieza)} className={`bg-teal inline-flex h-11 items-center justify-center rounded-full border-0 px-5 text-sm font-medium text-white ${className}`}>Agregar al pedido</button>;
}

const campo = "h-11 rounded-full border border-borde bg-input px-4 text-sm text-text outline-none focus:border-teal";

export function PanelCarrito({ slug, sedes, whatsapp, mostrarPrecios, envios, pagoEnLinea }: {
  slug: string; sedes: { id: string; nombre: string }[]; whatsapp: string | null; mostrarPrecios: boolean; envios: string | null; pagoEnLinea: boolean;
}) {
  const { items, abierto, setAbierto, cambiar, vaciar } = useCarrito();
  const [d, setD] = useState({ nombre: "", telefono: "", email: "", ciudad: "", entrega: "recoger" as "recoger" | "envio", sede_id: sedes[0]?.id ?? "", direccion: "", notas: "", sitio_web: "", forma_pago: (pagoEnLinea ? "en_linea" : "whatsapp") as "en_linea" | "whatsapp" });
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<{ numero: string; total: number } | null>(null);
  const [enviando, iniciar] = useTransition();
  const total = items.reduce((a, i) => a + i.precio * i.cantidad, 0);
  if (!abierto) return null;

  const enviar = () => iniciar(async () => {
    setError(null);
    const r = await enviarPedido({ slug, items: items.map((i) => ({ producto_id: i.id, cantidad: i.cantidad })), ...d, forma_pago: pagoEnLinea && mostrarPrecios ? d.forma_pago : "whatsapp" });
    if (r.error) return setError(r.error);
    if (r.pago) { vaciar(); window.location.assign(r.pago); return; }
    setListo({ numero: r.numero!, total: r.total! }); vaciar();
  });
  const wa = (texto: string) => whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "").replace(/^(\d{10})$/, "57$1")}?text=${encodeURIComponent(texto)}` : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]" onClick={() => setAbierto(false)}>
      <aside role="dialog" aria-label="Tu pedido" onClick={(e) => e.stopPropagation()}
        className="animate-bi flex h-full w-full max-w-[440px] flex-col gap-4 overflow-y-auto border-l border-borde bg-surface p-6 shadow-suave">
        <div className="flex items-center justify-between">
          <span className="text-xl font-light">{listo ? "¡Pedido recibido!" : "Tu pedido"}</span>
          <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="size-9 rounded-full border-0 bg-chip text-text">×</button>
        </div>
        {listo ? (
          <div className="flex flex-col gap-3 text-sm">
            <p className="m-0">Tu número de pedido es <b className="font-mono">{listo.numero}</b>. Te escribiremos por WhatsApp para confirmar disponibilidad, pago y entrega.</p>
            {mostrarPrecios && <p className="m-0 text-muted">Total estimado: {cop(listo.total)}</p>}
            {wa(`Hola, acabo de hacer el pedido ${listo.numero} en la tienda en línea.`) && (
              <a href={wa(`Hola, acabo de hacer el pedido ${listo.numero} en la tienda en línea.`)!} target="_blank" rel="noreferrer" className="bg-teal inline-flex h-11 items-center justify-center rounded-full px-5 text-white no-underline">Escribir por WhatsApp</a>
            )}
          </div>
        ) : items.length === 0 ? (
          <p className="m-0 text-sm text-muted">Aún no has agregado piezas.</p>
        ) : (
          <>
            {items.map((i) => (
              <div key={i.id} className="flex items-center gap-3 border-b border-line pb-3">
                <span className="size-14 flex-none overflow-hidden rounded-2xl bg-chip">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {i.foto && <img src={i.foto} alt="" className="size-full object-cover" />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{i.nombre}</span>
                  <span className="text-xs text-muted">{i.codigo}{mostrarPrecios ? ` · ${cop(i.precio)}` : ""}</span>
                </span>
                <span className="flex items-center gap-1">
                  <button type="button" aria-label="Quitar una" onClick={() => cambiar(i.id, i.cantidad - 1)} className="size-8 rounded-full border border-borde bg-transparent text-text">−</button>
                  <span className="w-5 text-center text-sm">{i.cantidad}</span>
                  <button type="button" aria-label="Agregar una" onClick={() => cambiar(i.id, i.cantidad + 1)} className="size-8 rounded-full border border-borde bg-transparent text-text">+</button>
                </span>
              </div>
            ))}
            {mostrarPrecios && <div className="flex justify-between text-lg"><span>Total</span><span className="font-medium">{cop(total)}</span></div>}
            <div className="flex flex-col gap-2.5">
              <input className={campo} placeholder="Nombre completo" value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} aria-label="Nombre" />
              <input className={campo} placeholder="Celular (WhatsApp)" inputMode="tel" value={d.telefono} onChange={(e) => setD({ ...d, telefono: e.target.value })} aria-label="Celular" />
              <input className={campo} placeholder="Correo (opcional)" type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} aria-label="Correo" />
              <div className="flex gap-2">
                {(["recoger", "envio"] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setD({ ...d, entrega: k })}
                    className={`h-10 flex-1 rounded-full border text-sm ${d.entrega === k ? "border-teal bg-teal text-white" : "border-ghost-border bg-transparent text-text"}`}>
                    {k === "recoger" ? "Recoger en tienda" : "Envío a domicilio"}
                  </button>
                ))}
              </div>
              {d.entrega === "recoger" && sedes.length > 1 && (
                <select className={campo} value={d.sede_id} onChange={(e) => setD({ ...d, sede_id: e.target.value })} aria-label="Sede">
                  {sedes.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              )}
              {d.entrega === "envio" && (
                <>
                  <input className={campo} placeholder="Ciudad" value={d.ciudad} onChange={(e) => setD({ ...d, ciudad: e.target.value })} aria-label="Ciudad" />
                  <input className={campo} placeholder="Dirección" value={d.direccion} onChange={(e) => setD({ ...d, direccion: e.target.value })} aria-label="Dirección" />
                  {envios && <p className="m-0 text-xs text-muted">{envios}</p>}
                </>
              )}
              <textarea className="rounded-2xl border border-borde bg-input px-4 py-3 text-sm text-text outline-none focus:border-teal" rows={2} placeholder="Talla, grabado u otra nota (opcional)"
                value={d.notas} onChange={(e) => setD({ ...d, notas: e.target.value })} aria-label="Notas" />
              <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px]" value={d.sitio_web} onChange={(e) => setD({ ...d, sitio_web: e.target.value })} />
            </div>
            {pagoEnLinea && mostrarPrecios && (
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-1 text-sm">¿Cómo quieres pagar?</legend>
                {([["en_linea", "Pagar ahora en línea", "Tarjeta, PSE, Nequi o Bancolombia, con Wompi"], ["whatsapp", "Coordinar el pago por WhatsApp", "Te escribimos para confirmar y pagar"]] as const).map(([k, t, sub]) => (
                  <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${d.forma_pago === k ? "border-teal bg-teal-soft" : "border-borde"}`}>
                    <input type="radio" name="forma_pago" className="mt-1 accent-[var(--teal)]" checked={d.forma_pago === k} onChange={() => setD({ ...d, forma_pago: k })} />
                    <span className="flex flex-col"><span className="font-medium">{t}</span><span className="text-xs text-muted">{sub}</span></span>
                  </label>
                ))}
              </fieldset>
            )}
            {error && <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-2 text-sm text-bad-fg">{error}</p>}
            <button type="button" onClick={enviar} disabled={enviando} className="bg-teal h-12 rounded-full border-0 text-base font-medium text-white">
              {enviando ? "Un momento…" : d.forma_pago === "en_linea" && pagoEnLinea && mostrarPrecios ? `Pagar ${cop(total)}` : "Enviar pedido"}
            </button>
            <p className="m-0 text-center text-xs text-muted">
              {d.forma_pago === "en_linea" && pagoEnLinea && mostrarPrecios
                ? "Te llevamos al pago seguro de Wompi. Al aprobarse, apartamos tus piezas y te escribimos para la entrega."
                : "No pagas nada todavía. Te contactamos para confirmar la pieza, el pago y la entrega."} Tus datos se usan solo para atender este pedido.
            </p>
          </>
        )}
      </aside>
    </div>
  );
}
