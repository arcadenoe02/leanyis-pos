"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { Boton, Icono, formatoCOP, formatoFecha } from "@/components/ui";
import { Escaner } from "@/components/vender/escaner";
import { buscarClientes, crearCliente, registrarVenta, type ClienteCorto } from "@/lib/acciones/ventas";
import { MATERIALES, METODOS, enlaceWhatsApp, fechaEnDias, type Material, type Metodo } from "@/lib/formato";

export type ProductoPOS = { id: string; codigo: string; nombre: string; detalle: string; material: Material; precio: number; stock: number };
type Linea = { id: string; cantidad: number; descuento: number };
type Pago = { metodo: Metodo; monto: string; recibido: string; referencia: string };
type Resultado = { id: string; numero: string; cambio: number; total: number; tipo: "contado" | "separe"; cliente: ClienteCorto | null };

const CATS: ("todo" | Material)[] = ["todo", "oro", "plata", "esmeralda", "laminado", "otro"];
const n = (s: string) => Math.max(0, Math.round(Number(s.replace(/\D/g, "")) || 0));

export function PuntoDeVenta({ sedeId, productos, abonoMinPct, plazoDias, ivaPct, empresa, deshabilitado }: {
  sedeId: string; productos: ProductoPOS[]; abonoMinPct: number; plazoDias: number; ivaPct: number; empresa: string; deshabilitado: boolean;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<(typeof CATS)[number]>("todo");
  const [carrito, setCarrito] = useState<Linea[]>([]);
  const [tipo, setTipo] = useState<"contado" | "separe">("contado");
  const [pagos, setPagos] = useState<Pago[]>([{ metodo: "efectivo", monto: "", recibido: "", referencia: "" }]);
  const [cliente, setCliente] = useState<ClienteCorto | null>(null);
  const [escaneando, setEscaneando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [enviando, iniciar] = useTransition();
  const busqueda = useRef<HTMLInputElement>(null);

  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    return productos.filter((p) => (cat === "todo" || p.material === cat) && (!t || p.nombre.toLowerCase().includes(t) || p.codigo.toLowerCase().includes(t))).slice(0, 60);
  }, [productos, q, cat]);

  const lineas = carrito.map((l) => ({ ...l, p: porId.get(l.id)! })).filter((l) => l.p);
  const subtotal = lineas.reduce((a, l) => a + l.p.precio * l.cantidad, 0);
  const descuento = lineas.reduce((a, l) => a + l.descuento, 0);
  const total = subtotal - descuento;
  const pagado = pagos.reduce((a, p) => a + n(p.monto), 0);
  const minimo = Math.ceil((total * abonoMinPct) / 100);
  const cambio = pagos.reduce((a, p) => a + (p.metodo === "efectivo" && p.recibido ? Math.max(n(p.recibido) - n(p.monto), 0) : 0), 0);
  const falta = tipo === "contado" ? total - pagado : Math.max(minimo - pagado, 0);

  const agregar = useCallback((id: string) => {
    const p = porId.get(id);
    if (!p) return;
    setCarrito((c) => {
      const i = c.findIndex((x) => x.id === id);
      const actual = i >= 0 ? c[i].cantidad : 0;
      if (actual >= p.stock) {
        setAviso(`No hay más unidades de ${p.nombre} en esta sede.`);
        return c;
      }
      setAviso(null);
      return i >= 0 ? c.map((x, k) => (k === i ? { ...x, cantidad: x.cantidad + 1 } : x)) : [...c, { id, cantidad: 1, descuento: 0 }];
    });
  }, [porId]);

  const porCodigo = useCallback((codigo: string) => {
    const p = productos.find((x) => x.codigo.toLowerCase() === codigo.trim().toLowerCase());
    if (p) { agregar(p.id); setQ(""); return true; }
    setAviso(`No encontré la pieza con código ${codigo}.`);
    return false;
  }, [productos, agregar]);

  const alLeer = useCallback((texto: string) => { setEscaneando(false); porCodigo(texto); }, [porCodigo]);

  function cambiarLinea(id: string, cambio: Partial<Linea>) {
    setCarrito((c) => c.map((x) => (x.id === id ? { ...x, ...cambio } : x)).filter((x) => x.cantidad > 0));
  }
  function cambiarPago(i: number, cambio: Partial<Pago>) {
    setPagos((ps) => ps.map((p, k) => (k === i ? { ...p, ...cambio } : p)));
  }
  function completarPago(i: number) {
    const otros = pagos.reduce((a, p, k) => (k === i ? a : a + n(p.monto)), 0);
    cambiarPago(i, { monto: String(Math.max((tipo === "contado" ? total : minimo) - otros, 0)) });
  }

  function cobrar() {
    setError(null);
    iniciar(async () => {
      const r = await registrarVenta({
        sede_id: sedeId, tipo, cliente_id: cliente?.id ?? null, notas: null,
        items: lineas.map((l) => ({ producto_id: l.id, cantidad: l.cantidad, descuento: l.descuento })),
        pagos: pagos.filter((p) => n(p.monto) > 0).map((p) => ({
          metodo: p.metodo, monto: n(p.monto), recibido: p.metodo === "efectivo" && p.recibido ? n(p.recibido) : null, referencia: p.referencia || null,
        })),
      });
      if (r.error || !r.id) { setError(r.error ?? "No se pudo registrar la venta."); return; }
      setResultado({ id: r.id, numero: r.numero!, cambio: r.cambio ?? 0, total, tipo, cliente });
      setCarrito([]); setPagos([{ metodo: "efectivo", monto: "", recibido: "", referencia: "" }]); setCliente(null); setTipo("contado");
    });
  }

  if (resultado) {
    const msg = resultado.tipo === "separe"
      ? `Hola ${resultado.cliente?.nombre.split(" ")[0] ?? ""}, gracias por tu plan separe ${resultado.numero} en ${empresa}. Total ${formatoCOP(resultado.total)}. Te esperamos para tus abonos.`
      : `Hola ${resultado.cliente?.nombre.split(" ")[0] ?? ""}, gracias por tu compra en ${empresa}. Tu comprobante es ${resultado.numero} por ${formatoCOP(resultado.total)}.`;
    return (
      <section className="animate-bi mx-auto flex w-full max-w-lg flex-col items-center gap-4 rounded-3xl border border-borde bg-card p-8 text-center shadow-suave">
        <span className="flex size-14 items-center justify-center rounded-full bg-teal text-white"><Icono d="M5 12l5 5L20 7" size={26} /></span>
        <span className="text-2xl font-light">{resultado.tipo === "separe" ? "Separe creado" : "Venta registrada"}</span>
        <span className="font-mono text-lg">{resultado.numero}</span>
        {resultado.cambio > 0 && <span className="rounded-2xl bg-chip px-5 py-3 text-lg">Cambio: <b>{formatoCOP(resultado.cambio)}</b></span>}
        <div className="flex flex-wrap justify-center gap-2">
          <Link href={`/recibo/${resultado.id}`} target="_blank" className="inline-flex h-[42px] items-center rounded-full border border-ghost-border bg-ghost px-4 text-sm text-text no-underline">Imprimir comprobante</Link>
          {resultado.cliente?.telefono && (
            <a href={enlaceWhatsApp(resultado.cliente.telefono, msg)} target="_blank" rel="noreferrer" className="inline-flex h-[42px] items-center rounded-full border border-ghost-border bg-ghost px-4 text-sm text-text no-underline">Enviar por WhatsApp</a>
          )}
          <Boton onClick={() => { setResultado(null); setTimeout(() => busqueda.current?.focus(), 50); }}>Nueva venta</Boton>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      {escaneando && <Escaner alLeer={alLeer} alCerrar={() => setEscaneando(false)} />}

      {/* Catálogo */}
      <section className="animate-bi flex min-w-0 flex-[999_1_440px] flex-col gap-3.5 rounded-3xl border border-borde bg-card p-[18px] shadow-suave">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-full border border-borde bg-input px-3.5">
            <Icono d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" size={15} className="text-muted" />
            <input
              ref={busqueda} autoFocus value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pieza o escanear código"
              onKeyDown={(e) => { if (e.key === "Enter" && q.trim()) { e.preventDefault(); if (!porCodigo(q) && visibles.length === 1) { agregar(visibles[0].id); setQ(""); } } }}
              placeholder="Nombre o código · el lector escribe aquí" className="min-w-0 flex-1 border-0 bg-transparent text-sm text-text outline-none"
            />
          </label>
          <button type="button" onClick={() => setEscaneando(true)} className="flex h-10 items-center gap-2 rounded-full border-0 bg-av px-4 text-sm text-av-text">
            <Icono d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z" size={15} /> Cámara
          </button>
        </div>
        <div className="ns flex gap-2 overflow-x-auto">
          {CATS.map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)}
              className={`h-9 flex-none rounded-full border px-3.5 text-sm ${cat === c ? "border-teal bg-teal text-white" : "border-ghost-border bg-transparent text-text"}`}>
              {c === "todo" ? "Todo" : MATERIALES[c]}
            </button>
          ))}
        </div>
        {aviso && <p role="status" className="m-0 rounded-2xl bg-warn-bg px-4 py-2 text-sm text-warn-fg">{aviso}</p>}
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(170px,1fr))]">
          {visibles.map((p) => (
            <button key={p.id} type="button" onClick={() => agregar(p.id)} disabled={p.stock === 0 || deshabilitado}
              className="hv flex flex-col gap-1.5 rounded-[20px] border border-borde bg-solid p-3.5 text-left text-text">
              <span className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-chip text-teal-ink">
                <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth=".9" strokeLinejoin="round" aria-hidden="true"><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" /><path d="M10 7h4l3 3v4l-3 3h-4l-3-3v-4z" /></svg>
              </span>
              <span className="text-[10px] tracking-[.1em] text-muted">{p.codigo}</span>
              <span className="font-medium leading-tight">{p.nombre}</span>
              <span className="text-xs text-muted">{p.detalle}</span>
              <span className="mt-auto flex items-center justify-between text-sm"><b className="font-medium">{formatoCOP(p.precio)}</b><span className={p.stock === 0 ? "text-bad-fg" : "text-muted"}>{p.stock} und</span></span>
            </button>
          ))}
          {visibles.length === 0 && <p className="col-span-full py-8 text-center text-sm text-muted">No hay piezas con ese filtro en esta sede.</p>}
        </div>
      </section>

      {/* Cuenta */}
      <section className="animate-bi flex min-w-0 flex-[1_1_340px] flex-col gap-3.5 rounded-3xl border border-borde bg-card p-[18px] shadow-suave" style={{ animationDelay: ".08s" }} aria-label="Cuenta">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-chip p-1">
          {(["contado", "separe"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTipo(t)} className={`h-9 rounded-full border-0 text-sm ${tipo === t ? "bg-solid font-medium text-text shadow-sm" : "bg-transparent text-muted"}`}>
              {t === "contado" ? "De contado" : "Plan separe"}
            </button>
          ))}
        </div>

        <SelectorCliente cliente={cliente} setCliente={setCliente} requerido={tipo === "separe"} />

        <div className="flex flex-col">
          {lineas.length === 0 && <p className="m-0 py-6 text-center text-sm text-muted">Escanea o toca una pieza para agregarla.</p>}
          {lineas.map((l) => (
            <div key={l.id} className="flex flex-col gap-1.5 border-t border-line py-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="flex flex-col"><span className="font-medium">{l.p.nombre}</span><span className="text-xs text-muted">{l.p.codigo} · {formatoCOP(l.p.precio)}</span></span>
                <span className="font-medium">{formatoCOP(l.p.precio * l.cantidad - l.descuento)}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <button type="button" aria-label="Quitar una" onClick={() => cambiarLinea(l.id, { cantidad: l.cantidad - 1 })} className="size-7 rounded-full border border-ghost-border bg-transparent text-text">−</button>
                <span className="w-6 text-center">{l.cantidad}</span>
                <button type="button" aria-label="Agregar una" onClick={() => agregar(l.id)} className="size-7 rounded-full border border-ghost-border bg-transparent text-text">+</button>
                <label className="ml-auto flex items-center gap-1.5 text-xs text-muted">Descuento
                  <input inputMode="numeric" value={l.descuento || ""} placeholder="0"
                    onChange={(e) => cambiarLinea(l.id, { descuento: Math.min(n(e.target.value), l.p.precio * l.cantidad) })}
                    className="h-7 w-24 rounded-full border border-borde bg-input px-2.5 text-right text-sm text-text outline-none" />
                </label>
              </div>
            </div>
          ))}
        </div>

        {lineas.length > 0 && (
          <>
            <div className="flex flex-col gap-1 rounded-2xl bg-chip px-4 py-3 text-sm">
              {descuento > 0 && <div className="flex justify-between text-muted"><span>Subtotal</span><span>{formatoCOP(subtotal)}</span></div>}
              {descuento > 0 && <div className="flex justify-between text-muted"><span>Descuentos</span><span>−{formatoCOP(descuento)}</span></div>}
              <div className="flex justify-between text-lg"><span>Total</span><b className="font-medium">{formatoCOP(total)}</b></div>
              <div className="flex justify-between text-xs text-muted"><span>IVA incluido</span><span>{formatoCOP(total - total / (1 + ivaPct / 100))}</span></div>
              {tipo === "separe" && (
                <div className="mt-1 flex justify-between text-xs text-muted"><span>Abono mínimo {abonoMinPct} % · plazo {plazoDias} días</span><span>{formatoCOP(minimo)}</span></div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs text-muted">{tipo === "separe" ? "Abono inicial" : "Pagos"} · puedes combinar varios medios</span>
              {pagos.map((p, i) => (
                <div key={i} className="flex flex-col gap-2 rounded-2xl border border-borde p-2.5">
                  <div className="flex gap-2">
                    <select aria-label="Medio de pago" value={p.metodo} onChange={(e) => cambiarPago(i, { metodo: e.target.value as Metodo })}
                      className="h-9 min-w-0 flex-1 rounded-full border border-borde bg-input px-3 text-sm text-text">
                      {Object.entries(METODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <input aria-label="Monto" inputMode="numeric" value={p.monto ? Number(n(p.monto)).toLocaleString("es-CO") : ""} placeholder="Monto"
                      onFocus={() => !p.monto && completarPago(i)} onChange={(e) => cambiarPago(i, { monto: e.target.value })}
                      className="h-9 w-32 rounded-full border border-borde bg-input px-3 text-right text-sm text-text outline-none" />
                    {pagos.length > 1 && (
                      <button type="button" aria-label="Quitar pago" onClick={() => setPagos((ps) => ps.filter((_, k) => k !== i))} className="size-9 rounded-full border-0 bg-transparent text-muted">×</button>
                    )}
                  </div>
                  {p.metodo === "efectivo" ? (
                    <input aria-label="Recibido en efectivo" inputMode="numeric" value={p.recibido ? Number(n(p.recibido)).toLocaleString("es-CO") : ""} placeholder="Recibido (para calcular el cambio)"
                      onChange={(e) => cambiarPago(i, { recibido: e.target.value })} className="h-9 rounded-full border border-borde bg-input px-3 text-sm text-text outline-none" />
                  ) : (
                    <input aria-label="Referencia" value={p.referencia} placeholder="Referencia o voucher (opcional)"
                      onChange={(e) => cambiarPago(i, { referencia: e.target.value })} className="h-9 rounded-full border border-borde bg-input px-3 text-sm text-text outline-none" />
                  )}
                </div>
              ))}
              <button type="button" onClick={() => setPagos((ps) => [...ps, { metodo: "tarjeta_debito", monto: "", recibido: "", referencia: "" }])}
                className="self-start border-0 bg-transparent p-0 text-sm text-teal-ink">+ Agregar otro medio de pago</button>
            </div>

            {cambio > 0 && <p className="m-0 text-sm">Cambio para el cliente: <b>{formatoCOP(cambio)}</b></p>}
            {error && <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-2 text-sm text-bad-fg">{error}</p>}
            <Boton onClick={cobrar} disabled={enviando || deshabilitado || falta > 0 || (tipo === "contado" && pagado !== total) || (tipo === "separe" && (!cliente || pagado > total))} className="h-12 text-base">
              {enviando ? "Registrando…" : falta > 0 ? `Faltan ${formatoCOP(falta)}` : tipo === "separe" ? `Crear separe · vence ${formatoFecha(fechaEnDias(plazoDias))}` : `Cobrar ${formatoCOP(total)}`}
            </Boton>
            {tipo === "contado" && pagado > total && <p className="m-0 text-xs text-bad-fg">Los pagos superan el total. Ajusta los montos.</p>}
          </>
        )}
      </section>
    </div>
  );
}

export function SelectorCliente({ cliente, setCliente, requerido }: { cliente: ClienteCorto | null; setCliente: (c: ClienteCorto | null) => void; requerido: boolean }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<ClienteCorto[]>([]);
  const [nuevo, setNuevo] = useState(false);
  const [datos, setDatos] = useState({ nombre: "", documento: "", telefono: "" });
  const [error, setError] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  const temporizador = useRef<ReturnType<typeof setTimeout>>(undefined);

  if (cliente) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-chip px-4 py-2.5 text-sm">
        <span className="flex flex-col"><span className="font-medium">{cliente.nombre}</span><span className="text-xs text-muted">{[cliente.documento, cliente.telefono].filter(Boolean).join(" · ") || "Sin datos de contacto"}</span>
          {!!cliente.puntos && <span className="texto-oro text-xs font-medium">{cliente.puntos.toLocaleString("es-CO")} puntos para canjear</span>}</span>
        <button type="button" onClick={() => setCliente(null)} className="border-0 bg-transparent text-xs text-muted">Cambiar</button>
      </div>
    );
  }
  if (nuevo) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-borde p-3">
        <span className="text-xs text-muted">Nuevo cliente</span>
        {(["nombre", "documento", "telefono"] as const).map((k) => (
          <input key={k} aria-label={k} value={datos[k]} onChange={(e) => setDatos({ ...datos, [k]: e.target.value })}
            placeholder={{ nombre: "Nombre completo", documento: "Cédula o NIT", telefono: "Celular (WhatsApp)" }[k]}
            inputMode={k === "nombre" ? "text" : "numeric"} className="h-9 rounded-full border border-borde bg-input px-3 text-sm text-text outline-none" />
        ))}
        {error && <span className="text-xs text-bad-fg">{error}</span>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setNuevo(false)} className="h-9 rounded-full border-0 bg-transparent px-3 text-sm text-muted">Cancelar</button>
          <button type="button" onClick={() => iniciar(async () => { const r = await crearCliente({ ...datos, email: "", tipo_documento: "CC", acepta_mensajes: true }); if (r.error) setError(r.error); else { setCliente(r.cliente!); setNuevo(false); } })}
            className="h-9 rounded-full border-0 bg-teal px-4 text-sm text-white">Guardar cliente</button>
        </div>
      </div>
    );
  }
  return (
    <div className="relative flex flex-col gap-1">
      <div className="flex gap-2">
        <input value={q} aria-label="Buscar cliente" placeholder={requerido ? "Cliente (obligatorio en separe)" : "Cliente (opcional) · nombre, cédula o celular"}
          onChange={(e) => { const v = e.target.value; setQ(v); clearTimeout(temporizador.current); temporizador.current = setTimeout(() => iniciar(async () => setRes(await buscarClientes(v))), 250); }}
          className={`h-10 min-w-0 flex-1 rounded-full border bg-input px-4 text-sm text-text outline-none ${requerido ? "border-teal" : "border-borde"}`} />
        <button type="button" onClick={() => { setNuevo(true); setDatos({ nombre: /\d/.test(q) ? "" : q, documento: /^\d+$/.test(q) ? q : "", telefono: "" }); }}
          className="h-10 rounded-full border border-ghost-border bg-ghost px-3 text-sm text-text">+ Nuevo</button>
      </div>
      {res.length > 0 && q && (
        <div className="absolute top-11 z-10 flex w-full flex-col rounded-2xl border border-borde bg-surface p-1 shadow-suave">
          {res.map((c) => (
            <button key={c.id} type="button" onClick={() => { setCliente(c); setQ(""); setRes([]); }} className="flex flex-col rounded-xl border-0 bg-transparent px-3 py-2 text-left text-sm text-text hover:bg-chip">
              <span className="font-medium">{c.nombre}</span><span className="text-xs text-muted">{[c.documento, c.telefono].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
