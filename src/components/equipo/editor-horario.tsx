"use client";

import { useState } from "react";
import { DIAS } from "@/lib/formato";

type Dia = { dia: number; descanso: boolean; entrada: string; salida: string; almuerzo_min: number };

const minutos = (d: Dia) => {
  if (d.descanso || !d.entrada || !d.salida) return 0;
  const [a, b] = d.entrada.split(":").map(Number), [c, e] = d.salida.split(":").map(Number);
  return Math.max(c * 60 + e - (a * 60 + b) - d.almuerzo_min, 0);
};

/** Siete filas (lunes a domingo) con total semanal en vivo frente a la jornada máxima. */
export function EditorHorario({ inicial, jornada }: { inicial: Dia[]; jornada: number }) {
  const [dias, setDias] = useState<Dia[]>(inicial);
  const total = dias.reduce((a, d) => a + minutos(d), 0) / 60;
  const descansos = dias.filter((d) => d.descanso).length;
  const set = (i: number, c: Partial<Dia>) => setDias((ds) => ds.map((d, k) => (k === i ? { ...d, ...c } : d)));

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[52px_1fr_1fr_90px_auto] items-center gap-2 px-1 text-xs text-muted max-sm:hidden">
        <span>Día</span><span>Entrada</span><span>Salida</span><span>Almuerzo</span><span>Descanso</span>
      </div>
      {dias.map((d, i) => (
        <div key={d.dia} className={`grid grid-cols-[52px_1fr_1fr_90px_auto] items-center gap-2 rounded-2xl px-1 py-1 ${d.descanso ? "bg-teal-soft" : ""}`}>
          <span className="font-medium">{DIAS[i]}</span>
          <input type="time" name={`entrada_${d.dia}`} aria-label={`Entrada ${DIAS[i]}`} value={d.entrada} disabled={d.descanso} onChange={(e) => set(i, { entrada: e.target.value })}
            className="h-9 min-w-0 rounded-full border border-borde bg-input px-3 text-sm text-text disabled:opacity-40" />
          <input type="time" name={`salida_${d.dia}`} aria-label={`Salida ${DIAS[i]}`} value={d.salida} disabled={d.descanso} onChange={(e) => set(i, { salida: e.target.value })}
            className="h-9 min-w-0 rounded-full border border-borde bg-input px-3 text-sm text-text disabled:opacity-40" />
          <select name={`almuerzo_${d.dia}`} aria-label={`Almuerzo ${DIAS[i]}`} value={d.almuerzo_min} disabled={d.descanso} onChange={(e) => set(i, { almuerzo_min: Number(e.target.value) })}
            className="h-9 rounded-full border border-borde bg-input px-2 text-sm text-text disabled:opacity-40">
            {[0, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
          <label className="flex items-center justify-center gap-1.5 text-xs">
            <input type="checkbox" name={`descanso_${d.dia}`} checked={d.descanso} onChange={(e) => set(i, { descanso: e.target.checked })} className="size-4 accent-[var(--teal)]" />
            <span className="sm:hidden">Descanso</span>
          </label>
        </div>
      ))}
      <div className={`mt-1 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm ${total > jornada || descansos === 0 ? "bg-bad-bg text-bad-fg" : "bg-chip"}`}>
        <span>Total semanal: <b>{total.toFixed(1).replace(".", ",")} h</b> de {jornada} h máximo</span>
        <span>{descansos === 0 ? "Falta el día de descanso" : `${descansos} día${descansos > 1 ? "s" : ""} de descanso`}</span>
      </div>
    </div>
  );
}
