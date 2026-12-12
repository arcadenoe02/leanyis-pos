"use client";

import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

// Tallas de anillo (numeración usada en Colombia, igual a la de EE. UU.): diámetro interior en mm.
const TALLAS: [number, number][] = [
  [4, 14.9], [4.5, 15.3], [5, 15.7], [5.5, 16.1], [6, 16.5], [6.5, 16.9], [7, 17.3], [7.5, 17.7],
  [8, 18.1], [8.5, 18.5], [9, 18.9], [9.5, 19.4], [10, 19.8], [10.5, 20.2], [11, 20.6], [12, 21.4], [13, 22.2],
];
const TARJETA_MM = 85.6; // ancho de una tarjeta bancaria o de la cédula (formato ID-1)
const CLAVE = "px-por-mm";
const suscribirse = () => () => {};
const leerEscala = () => Number(localStorage.getItem(CLAVE)) || 0;

/** Guía y medidor de talla en pantalla: se calibra con una tarjeta y se compara con un anillo propio. */
export function GuiaTallas({ claro = false }: { claro?: boolean }) {
  const [abierta, setAbierta] = useState(false);
  const guardada = useSyncExternalStore(suscribirse, leerEscala, () => 0);
  const [escala, setEscala] = useState<number | null>(null); // px por mm
  const [paso, setPaso] = useState<"calibrar" | "medir" | null>(null);
  const [i, setI] = useState(6);
  const pxmm = escala ?? (guardada || 3.78);
  const etapa = paso ?? (guardada ? "medir" : "calibrar");
  const [talla, diam] = TALLAS[i];

  return (
    <>
      <button type="button" onClick={() => setAbierta(true)}
        className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm ${claro ? "border-white/25 bg-transparent text-[#eef3f1]" : "border-ghost-border bg-transparent text-text"}`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="13" r="7" /><path d="M9 4h6l-1.5 3h-3z" /></svg>
        Mide tu talla
      </button>
      {abierta && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]" onClick={() => setAbierta(false)}>
          <div role="dialog" aria-label="Medidor de talla de anillo" onClick={(e) => e.stopPropagation()}
            className="animate-bi flex max-h-[92vh] w-full max-w-[560px] flex-col gap-4 overflow-y-auto rounded-[28px] border border-borde bg-surface p-6 text-text shadow-suave">
            <div className="flex items-center justify-between">
              <span className="text-xl font-light">Medidor de talla</span>
              <button type="button" onClick={() => setAbierta(false)} aria-label="Cerrar" className="size-9 rounded-full border-0 bg-chip text-text">×</button>
            </div>

            {etapa === "calibrar" ? (
              <>
                <p className="m-0 text-sm text-muted">1. Pon una tarjeta (débito, crédito o tu cédula) sobre la pantalla y mueve el control hasta que la barra mida exactamente lo mismo que el lado largo de la tarjeta.</p>
                <div className="overflow-hidden py-2">
                  <div className="flex h-[54px] items-center justify-center rounded-lg border-2 border-dashed border-teal bg-teal-soft text-xs text-teal-ink"
                    style={{ width: `${TARJETA_MM * pxmm}px` }}>tarjeta</div>
                </div>
                <input type="range" min={2.5} max={7} step={0.01} value={pxmm} onChange={(e) => setEscala(Number(e.target.value))} aria-label="Tamaño de la barra" className="accent-[var(--teal)]" />
                <button type="button" onClick={() => { localStorage.setItem(CLAVE, String(pxmm)); setEscala(pxmm); setPaso("medir"); }}
                  className="bg-teal h-11 rounded-full border-0 text-sm font-medium text-white">Listo, ya coincide</button>
              </>
            ) : (
              <>
                <p className="m-0 text-sm text-muted">2. Pon sobre el círculo un anillo que te quede bien. Cambia la talla hasta que el círculo llene justo el borde interior del anillo.</p>
                <div className="flex h-[230px] items-center justify-center">
                  <div className="flex items-center justify-center rounded-full border-2 border-teal bg-teal-soft transition-all duration-200"
                    style={{ width: `${diam * pxmm}px`, height: `${diam * pxmm}px` }}>
                    <span className="text-xs text-teal-ink">{diam.toString().replace(".", ",")} mm</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button type="button" aria-label="Talla menor" onClick={() => setI(Math.max(0, i - 1))} className="size-10 rounded-full border border-borde bg-transparent text-text">−</button>
                  <input type="range" min={0} max={TALLAS.length - 1} value={i} onChange={(e) => setI(Number(e.target.value))} aria-label="Talla" className="flex-1 accent-[var(--teal)]" />
                  <button type="button" aria-label="Talla mayor" onClick={() => setI(Math.min(TALLAS.length - 1, i + 1))} className="size-10 rounded-full border border-borde bg-transparent text-text">+</button>
                </div>
                <p className="m-0 text-center text-lg">Tu talla: <b className="font-medium">{String(talla).replace(".", ",")}</b> <span className="text-sm text-muted">· circunferencia {(Math.PI * diam).toFixed(1).replace(".", ",")} mm</span></p>
                <p className="m-0 text-center text-xs text-muted">Anótala en las notas de tu pedido. ¿Dudas? Te asesoramos por WhatsApp.</p>
                <button type="button" onClick={() => setPaso("calibrar")} className="self-center border-0 bg-transparent text-xs text-muted underline">Volver a calibrar con la tarjeta</button>
              </>
            )}

            <details className="text-sm">
              <summary className="cursor-pointer text-muted">Ver tabla de tallas</summary>
              <table className="mt-2 w-full border-collapse text-left text-xs">
                <thead><tr className="text-muted"><th className="py-1">Talla</th><th>Diámetro</th><th>Circunferencia</th></tr></thead>
                <tbody>
                  {TALLAS.map(([t, d]) => (
                    <tr key={t} className="border-t border-line"><td className="py-1">{String(t).replace(".", ",")}</td><td>{d.toString().replace(".", ",")} mm</td><td>{(Math.PI * d).toFixed(1).replace(".", ",")} mm</td></tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
