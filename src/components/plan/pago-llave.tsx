"use client";

import { useActionState, useState } from "react";
import { Boton, Mensaje, formatoCOP } from "@/components/ui";
import { reportarPago } from "@/lib/acciones/suscripcion";
import { reducirImagen } from "@/lib/imagen";

export type OpcionPago = { valor: string; etiqueta: string; monto: number };
export type DatosLlave = { llave_breb: string | null; titular: string | null; instrucciones: string | null };

/** Pago a la llave Bre-B de la plataforma: copiar la llave, pagar desde el banco y reportar con comprobante. */
export function PagoConLlave({ opciones, datos, enRevision }: { opciones: OpcionPago[]; datos: DatosLlave | null; enRevision: number }) {
  const [elegida, setElegida] = useState(opciones[0]?.valor ?? "");
  const [copiado, setCopiado] = useState<"llave" | "monto" | null>(null);
  const [estado, enviar, enviando] = useActionState(async (prev: Parameters<typeof reportarPago>[0], form: FormData) => {
    const archivo = form.get("comprobante");
    if (archivo instanceof File && archivo.size > 0 && archivo.type.startsWith("image/")) {
      form.set("comprobante", await reducirImagen(archivo, 1600, 0.82));
    }
    return reportarPago(prev, form);
  }, undefined);
  const opcion = opciones.find((o) => o.valor === elegida) ?? opciones[0];

  if (!datos?.llave_breb) {
    return <Mensaje tono="warn">El pago por llave aún no está disponible. Escríbenos y te ayudamos a pagar tu mensualidad.</Mensaje>;
  }

  const copiar = async (texto: string, que: "llave" | "monto") => {
    try { await navigator.clipboard.writeText(texto); setCopiado(que); setTimeout(() => setCopiado(null), 1800); } catch { /* sin portapapeles */ }
  };

  return (
    <div className="flex flex-col gap-4">
      {opciones.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {opciones.map((o) => (
            <button key={o.valor} type="button" onClick={() => setElegida(o.valor)}
              className={`inline-flex h-9 items-center rounded-full border px-4 text-sm ${o.valor === elegida ? "border-teal bg-teal text-white" : "border-line bg-surface text-text hover:bg-chip"}`}>
              {o.etiqueta} · {formatoCOP(o.monto)}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4">
          <span className="text-xs text-muted">1. Paga a esta llave Bre-B</span>
          <span className="break-all font-mono text-xl font-medium tracking-wide">{datos.llave_breb}</span>
          {datos.titular && <span className="text-xs text-muted">A nombre de {datos.titular}</span>}
          <button type="button" onClick={() => copiar(datos.llave_breb!, "llave")} className="mt-1 self-start text-sm text-teal underline-offset-2 hover:underline">
            {copiado === "llave" ? "¡Llave copiada!" : "Copiar llave"}
          </button>
        </div>
        <div className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4">
          <span className="text-xs text-muted">Valor exacto a pagar</span>
          <span className="text-xl font-medium">{opcion ? formatoCOP(opcion.monto) : "—"}</span>
          <span className="text-xs text-muted">{opcion?.etiqueta}</span>
          {opcion && (
            <button type="button" onClick={() => copiar(String(opcion.monto), "monto")} className="mt-1 self-start text-sm text-teal underline-offset-2 hover:underline">
              {copiado === "monto" ? "¡Valor copiado!" : "Copiar valor"}
            </button>
          )}
        </div>
      </div>
      {datos.instrucciones && <p className="m-0 text-sm text-muted">{datos.instrucciones}</p>}
      <p className="m-0 text-sm text-muted">Abre la app de tu banco (Nequi, Bancolombia, Daviplata u otro), elige pagar con llave y pega la llave. Luego cuéntanos aquí:</p>

      <form action={enviar} className="flex flex-col gap-3">
        <input type="hidden" name="opcion" value={opcion?.valor ?? ""} />
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-muted">2. Número de comprobante o referencia</span>
          <input name="referencia" maxLength={80} placeholder="Ej.: M1234567" className="h-11 rounded-xl border border-line bg-surface px-3 text-text" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-muted">3. Captura o PDF del comprobante (opcional si pusiste la referencia)</span>
          <input name="comprobante" type="file" accept="image/*,application/pdf" className="text-sm" />
        </label>
        {estado?.error && <Mensaje tono="bad">{estado.error}</Mensaje>}
        {estado?.ok && <Mensaje tono="ok">{estado.ok}</Mensaje>}
        {enRevision > 0 && !estado?.ok && <Mensaje tono="warn">Tienes {enRevision === 1 ? "un pago" : `${enRevision} pagos`} en revisión. Te avisamos aquí apenas lo aprobemos.</Mensaje>}
        <div className="flex justify-end">
          <Boton type="submit" disabled={enviando || !opcion}>{enviando ? "Enviando…" : "Ya pagué"}</Boton>
        </div>
      </form>
    </div>
  );
}
