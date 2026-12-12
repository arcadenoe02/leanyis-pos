"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Boton, Mensaje } from "@/components/ui";
import { SelectorCliente } from "@/components/vender/punto-de-venta";
import { crearOrden } from "@/lib/acciones/taller";
import type { ClienteCorto } from "@/lib/acciones/ventas";
import { METODOS, TIPOS_TALLER, fechaEnDias, type Metodo, type TipoTaller } from "@/lib/formato";

const n = (s: string) => Math.max(0, Math.round(Number(s.replace(/\D/g, "")) || 0));
const caja = "h-11 rounded-full border border-borde bg-input px-4 text-sm text-text outline-none focus:border-teal";
const plata = (v: string) => (v ? n(v).toLocaleString("es-CO") : "");

export function NuevaOrden({ sedeId, cajaAbierta, deshabilitado }: { sedeId: string; cajaAbierta: boolean; deshabilitado: boolean }) {
  const router = useRouter();
  const [cliente, setCliente] = useState<ClienteCorto | null>(null);
  const [d, setD] = useState({
    tipo: "reparacion" as TipoTaller, pieza: "", trabajo: "", peso: "", precio: "", costo: "", tecnico: "",
    fecha: fechaEnDias(8), notas: "", anticipo: "", metodo: "efectivo" as Metodo, referencia: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const set = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }));

  const guardar = () => iniciar(async () => {
    setError(null);
    if (!cliente) return setError("Elige o crea el cliente.");
    const r = await crearOrden({
      sede_id: sedeId, cliente_id: cliente.id, tipo: d.tipo, pieza: d.pieza, trabajo: d.trabajo,
      peso_gramos: d.peso ? Number(d.peso.replace(",", ".")) : null, precio: n(d.precio), costo: n(d.costo),
      tecnico: d.tecnico || null, fecha_promesa: d.fecha || null, notas: d.notas || null,
      anticipo: n(d.anticipo), metodo: d.metodo, referencia: d.referencia || null,
    });
    if (r.error) return setError(r.error);
    window.open(`/recibo/taller/${r.id}`, "_blank");
    router.push(`/taller/${r.id}`);
  });

  return (
    <div className="flex flex-col gap-4">
      <SelectorCliente cliente={cliente} setCliente={setCliente} requerido />
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Tipo de trabajo</span>
          <select value={d.tipo} onChange={(e) => set({ tipo: e.target.value as TipoTaller })} className={caja}>
            {Object.entries(TIPOS_TALLER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Pieza que deja el cliente</span>
          <input value={d.pieza} onChange={(e) => set({ pieza: e.target.value })} placeholder="Anillo oro 18k con esmeralda" className={caja} />
        </label>
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Peso (g)</span>
          <input value={d.peso} inputMode="decimal" onChange={(e) => set({ peso: e.target.value })} placeholder="Opcional, para evitar reclamos" className={caja} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Qué hay que hacer</span>
        <textarea value={d.trabajo} onChange={(e) => set({ trabajo: e.target.value })} rows={2} placeholder="Subir de talla 6 a 7, pulir y rodinar"
          className="rounded-2xl border border-borde bg-input px-4 py-3 text-sm text-text outline-none focus:border-teal" />
      </label>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]">
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Valor para el cliente</span>
          <input value={plata(d.precio)} inputMode="numeric" onChange={(e) => set({ precio: e.target.value })} placeholder={d.tipo === "garantia" ? "0 (garantía)" : "$"} className={caja} />
        </label>
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Costo del joyero</span>
          <input value={plata(d.costo)} inputMode="numeric" onChange={(e) => set({ costo: e.target.value })} placeholder="Interno" className={caja} />
        </label>
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Joyero</span>
          <input value={d.tecnico} onChange={(e) => set({ tecnico: e.target.value })} placeholder="Quién lo hace" className={caja} />
        </label>
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Fecha de entrega</span>
          <input type="date" value={d.fecha} onChange={(e) => set({ fecha: e.target.value })} className={caja} />
        </label>
      </div>
      <div className="grid gap-3 rounded-2xl bg-chip p-3 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]">
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Anticipo (opcional)</span>
          <input value={plata(d.anticipo)} inputMode="numeric" onChange={(e) => set({ anticipo: e.target.value })} placeholder="$0" className={caja} />
        </label>
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Medio de pago</span>
          <select value={d.metodo} onChange={(e) => set({ metodo: e.target.value as Metodo })} className={caja}>
            {Object.entries(METODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5"><span className="text-xs text-muted">Referencia</span>
          <input value={d.referencia} onChange={(e) => set({ referencia: e.target.value })} className={caja} />
        </label>
        {n(d.anticipo) > 0 && !cajaAbierta && <span className="col-span-full text-xs text-bad-fg">Para recibir el anticipo abre la caja de la sede en Vender.</span>}
      </div>
      {error && <Mensaje tono="bad">{error}</Mensaje>}
      <div className="flex justify-end">
        <Boton onClick={guardar} disabled={enviando || deshabilitado}>{enviando ? "Guardando…" : "Crear orden e imprimir comprobante"}</Boton>
      </div>
    </div>
  );
}
