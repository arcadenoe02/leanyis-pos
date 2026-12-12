"use client";

import { useRef, useState, useTransition } from "react";
import { GuiaTallas } from "@/components/tienda/guia-tallas";
import { enviarDiseno } from "@/lib/acciones/tienda";
import { reducirImagen } from "@/lib/imagen";

const PIEZAS = ["Anillo", "Argolla", "Cadena", "Dije", "Aretes", "Pulsera", "Collar", "Otra"];
const OCASIONES = ["Compromiso", "Matrimonio", "Aniversario", "Regalo", "Para mí", "Transformar una joya"];
const MATERIALES = ["Oro amarillo 18k", "Oro blanco 18k", "Oro rosa 18k", "Plata 925", "Oro laminado", "Que me asesoren"];
const PIEDRAS = ["Esmeralda", "Diamante", "Circón", "Sin piedra", "Que me asesoren"];
const PRESUPUESTOS = ["Menos de $1.000.000", "$1 a $3 millones", "$3 a $6 millones", "Más de $6 millones", "Que me asesoren"];
const PASOS = ["La pieza", "Materiales", "Tu idea", "Contacto"];

const campo = "h-11 w-full rounded-full border border-borde bg-input px-4 text-sm text-text outline-none focus:border-teal";
const chip = (on: boolean) => `h-10 rounded-full border px-4 text-sm transition-colors ${on ? "border-teal bg-teal-soft text-teal-ink" : "border-ghost-border bg-transparent text-text hover:bg-chip"}`;

type Imagen = { archivo: File; vista: string };

export function FormDiseno({ slug, whatsapp, piezaInicial }: { slug: string; whatsapp: string | null; piezaInicial: string }) {
  const inicial = PIEZAS.find((p) => piezaInicial.toLowerCase().startsWith(p.toLowerCase())) ?? "";
  const [paso, setPaso] = useState(0);
  const [d, setD] = useState({
    pieza: inicial, ocasion: "", material: "", piedra: "", talla: "", descripcion: "", presupuesto: "", fecha_deseada: "",
    nombre: "", telefono: "", email: "", sitio_web: "",
  });
  const [imagenes, setImagenes] = useState<Imagen[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const [procesando, setProcesando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  const conTalla = ["Anillo", "Argolla"].includes(d.pieza);

  const agregarImagenes = async (lista: FileList | null) => {
    if (!lista?.length) return;
    setProcesando(true); setError(null);
    try {
      const nuevas: Imagen[] = [];
      for (const f of Array.from(lista).slice(0, 4 - imagenes.length)) {
        if (!f.type.startsWith("image/")) continue;
        const archivo = await reducirImagen(f, 1400, 0.82);
        nuevas.push({ archivo, vista: URL.createObjectURL(archivo) });
      }
      setImagenes((xs) => [...xs, ...nuevas].slice(0, 4));
    } catch { setError("No pudimos leer esa imagen. Prueba con otra (JPG o PNG)."); }
    setProcesando(false);
    if (entrada.current) entrada.current.value = "";
  };
  const quitar = (i: number) => setImagenes((xs) => { URL.revokeObjectURL(xs[i].vista); return xs.filter((_, j) => j !== i); });

  const validar = (p: number) => {
    if (p === 0 && !d.pieza) return "Elige qué pieza quieres.";
    if (p === 2 && d.descripcion.trim().length < 10) return "Cuéntanos un poco más de tu idea (mínimo 10 letras).";
    if (p === 3 && d.nombre.trim().length < 3) return "Escribe tu nombre.";
    if (p === 3 && d.telefono.replace(/\D/g, "").length < 7) return "Escribe tu celular.";
    return null;
  };
  const siguiente = () => { const e = validar(paso); setError(e); if (!e) setPaso(paso + 1); };
  const enviar = () => {
    const e = validar(3); setError(e); if (e) return;
    iniciar(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      Object.entries(d).forEach(([k, v]) => fd.set(k, v));
      imagenes.forEach((im) => fd.append("imagen", im.archivo));
      const r = await enviarDiseno(fd);
      if (r.error) return setError(r.error);
      setListo(r.numero!);
    });
  };

  if (listo) {
    const wa = whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "").replace(/^(\d{10})$/, "57$1")}?text=${encodeURIComponent(`Hola, envié mi diseño ${listo} desde la tienda en línea.`)}` : null;
    return (
      <section className="animate-bi flex flex-col items-center gap-4 rounded-[32px] border border-borde bg-card p-10 text-center shadow-suave">
        <svg width="64" height="64" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <g stroke="var(--teal-ink)" strokeWidth="2.2" strokeLinejoin="round"><path d="M22 14 L78 14 L94 38 L50 90 L6 38 Z" /><path d="M6 38 L94 38 M36 14 L28 38 L50 90 L72 38 L64 14" /></g>
        </svg>
        <h2 className="m-0 text-2xl font-light">¡Recibimos tu idea!</h2>
        <p className="m-0 max-w-[420px] text-sm text-muted">Tu número de diseño es <b className="font-mono text-text">{listo}</b>. Nuestro taller la revisa y te escribe por WhatsApp con la propuesta y la cotización.</p>
        {wa && <a href={wa} target="_blank" rel="noreferrer" className="bg-teal inline-flex h-11 items-center rounded-full px-5 text-sm font-medium text-white no-underline">Escribir por WhatsApp</a>}
      </section>
    );
  }

  return (
    <section className="animate-bi flex flex-col gap-5 rounded-[32px] border border-borde bg-card p-[clamp(20px,3vw,36px)] shadow-suave" style={{ animationDelay: ".06s" }}>
      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-xs text-muted">
          {PASOS.map((p, i) => <span key={p} className={i <= paso ? "text-teal-ink" : ""}>{i + 1}. {p}</span>)}
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-chip"><div className="h-full rounded-full bg-[var(--teal)] transition-all duration-500" style={{ width: `${((paso + 1) / PASOS.length) * 100}%` }} /></div>
      </div>

      {paso === 0 && (
        <div className="flex flex-col gap-4">
          <h2 className="m-0 text-xl font-light">¿Qué joya quieres crear?</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PIEZAS.map((p) => (
              <button key={p} type="button" onClick={() => set("pieza", p)} aria-pressed={d.pieza === p}
                className={`flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border text-sm transition-colors ${d.pieza === p ? "border-teal bg-teal-soft text-teal-ink" : "border-borde bg-transparent text-text hover:bg-chip"}`}>
                <svg width="22" height="22" viewBox="0 0 100 100" fill="none" aria-hidden="true"><g stroke="currentColor" strokeWidth="5" strokeLinejoin="round"><path d="M22 14 L78 14 L94 38 L50 90 L6 38 Z" /></g></svg>
                {p}
              </button>
            ))}
          </div>
          <span className="text-sm">¿Para qué ocasión? <span className="text-muted">(opcional)</span></span>
          <div className="flex flex-wrap gap-2">
            {OCASIONES.map((o) => <button key={o} type="button" onClick={() => set("ocasion", d.ocasion === o ? "" : o)} className={chip(d.ocasion === o)}>{o}</button>)}
          </div>
        </div>
      )}

      {paso === 1 && (
        <div className="flex flex-col gap-4">
          <h2 className="m-0 text-xl font-light">Materiales</h2>
          <span className="text-sm">Metal</span>
          <div className="flex flex-wrap gap-2">{MATERIALES.map((m) => <button key={m} type="button" onClick={() => set("material", m)} className={chip(d.material === m)}>{m}</button>)}</div>
          <span className="text-sm">Piedra</span>
          <div className="flex flex-wrap gap-2">{PIEDRAS.map((m) => <button key={m} type="button" onClick={() => set("piedra", m)} className={chip(d.piedra === m)}>{m}</button>)}</div>
          {conTalla && (
            <div className="flex flex-wrap items-center gap-3">
              <input className={`${campo} max-w-[180px]`} placeholder="Talla (ej. 7)" value={d.talla} onChange={(e) => set("talla", e.target.value)} aria-label="Talla" />
              <GuiaTallas />
            </div>
          )}
        </div>
      )}

      {paso === 2 && (
        <div className="flex flex-col gap-4">
          <h2 className="m-0 text-xl font-light">Cuéntanos tu idea</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {imagenes.map((im, i) => (
              <div key={im.vista} className="relative aspect-square overflow-hidden rounded-2xl border border-borde">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.vista} alt={`Referencia ${i + 1}`} className="size-full object-cover" />
                <button type="button" onClick={() => quitar(i)} aria-label="Quitar imagen" className="absolute right-1.5 top-1.5 size-7 rounded-full border-0 bg-black/55 text-white">×</button>
              </div>
            ))}
            {imagenes.length < 4 && (
              <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); agregarImagenes(e.dataTransfer.files); }}
                className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-ghost-border text-center text-xs text-muted hover:bg-chip">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
                {procesando ? "Procesando…" : "Subir imagen"}
                <input ref={entrada} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => agregarImagenes(e.target.files)} />
              </label>
            )}
          </div>
          <span className="text-xs text-muted">Hasta 4 imágenes: fotos de referencia, bocetos o la joya que quieres transformar. Solo las ve el taller.</span>
          <textarea rows={5} maxLength={1500} value={d.descripcion} onChange={(e) => set("descripcion", e.target.value)} aria-label="Describe tu idea"
            placeholder="Ej.: Un anillo de compromiso como el de la foto, pero con la esmeralda más pequeña y el aro delgado. Que lleve grabado «Siempre» por dentro."
            className="rounded-2xl border border-borde bg-input px-4 py-3 text-sm text-text outline-none focus:border-teal" />
        </div>
      )}

      {paso === 3 && (
        <div className="flex flex-col gap-4">
          <h2 className="m-0 text-xl font-light">Últimos detalles</h2>
          <span className="text-sm">Presupuesto aproximado</span>
          <div className="flex flex-wrap gap-2">{PRESUPUESTOS.map((m) => <button key={m} type="button" onClick={() => set("presupuesto", m)} className={chip(d.presupuesto === m)}>{m}</button>)}</div>
          <label className="flex flex-col gap-1 text-sm">¿Para cuándo la necesitas? <span className="text-xs text-muted">(opcional)</span>
            <input type="date" className={`${campo} max-w-[220px]`} value={d.fecha_deseada} onChange={(e) => set("fecha_deseada", e.target.value)} />
          </label>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input className={campo} placeholder="Nombre completo" value={d.nombre} onChange={(e) => set("nombre", e.target.value)} aria-label="Nombre" />
            <input className={campo} placeholder="Celular (WhatsApp)" inputMode="tel" value={d.telefono} onChange={(e) => set("telefono", e.target.value)} aria-label="Celular" />
            <input className={`${campo} sm:col-span-2`} placeholder="Correo (opcional)" type="email" value={d.email} onChange={(e) => set("email", e.target.value)} aria-label="Correo" />
          </div>
          <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px]" value={d.sitio_web} onChange={(e) => set("sitio_web", e.target.value)} />
          <div className="rounded-2xl bg-chip px-4 py-3 text-xs text-muted">
            <b className="text-text">Ficha de tu joya:</b> {[d.pieza, d.ocasion, d.material, d.piedra, d.talla && `talla ${d.talla}`, imagenes.length ? `${imagenes.length} imagen${imagenes.length > 1 ? "es" : ""}` : null].filter(Boolean).join(" · ")}
          </div>
        </div>
      )}

      {error && <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-2 text-sm text-bad-fg">{error}</p>}
      <div className="flex items-center justify-between gap-3">
        {paso > 0 ? <button type="button" onClick={() => { setError(null); setPaso(paso - 1); }} className="h-11 rounded-full border border-ghost-border bg-transparent px-5 text-sm text-text">Atrás</button> : <span />}
        {paso < 3
          ? <button type="button" onClick={siguiente} className="bg-teal h-11 rounded-full border-0 px-6 text-sm font-medium text-white">Continuar</button>
          : <button type="button" onClick={enviar} disabled={enviando || procesando} className="bg-teal h-11 rounded-full border-0 px-6 text-sm font-medium text-white">{enviando ? "Enviando…" : "Enviar mi diseño"}</button>}
      </div>
      {paso === 3 && <p className="m-0 text-center text-xs text-muted">Sin compromiso. Tus datos e imágenes se usan solo para atender tu diseño.</p>}
    </section>
  );
}
