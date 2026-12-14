"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { marcarAlertasVistas } from "@/lib/acciones/turnos";

export type AlertaEquipo = { id: string; tipo: "salida_anticipada" | "pausa_larga"; mensaje: string; motivo: string | null; created_at: string };

const hora = (iso: string) => new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** Avisos del equipo para la administración (salidas anticipadas, pausas largas). */
export function AlertasEquipo({ alertas }: { alertas: AlertaEquipo[] }) {
  const [enviando, iniciar] = useTransition();
  const router = useRouter();
  if (!alertas.length) return null;
  const vistas = () => iniciar(async () => { await marcarAlertasVistas(alertas.map((a) => a.id)); router.refresh(); });
  return (
    <section className="mb-4 flex flex-col gap-2 rounded-3xl border border-[rgba(201,164,92,.45)] bg-[linear-gradient(135deg,rgba(201,164,92,.12),rgba(16,163,108,.06))] p-4" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#c9a45c] opacity-60" /><span className="relative inline-flex size-2.5 rounded-full bg-[#c9a45c]" /></span>
          {alertas.length === 1 ? "Un aviso de tu equipo" : `${alertas.length} avisos de tu equipo`}
        </span>
        <span className="flex gap-3 text-sm">
          <Link href="/equipo" className="text-teal-ink no-underline hover:underline">Ver turnos</Link>
          <button type="button" onClick={vistas} disabled={enviando} className="border-0 bg-transparent p-0 text-muted hover:text-text">{enviando ? "…" : "Entendido"}</button>
        </span>
      </div>
      {alertas.map((a) => (
        <div key={a.id} className="flex flex-col gap-0.5 border-t border-line pt-2 text-sm">
          <span>{a.tipo === "salida_anticipada" ? "Salida antes de tiempo · " : "Pausa larga · "}{a.mensaje}</span>
          <span className="text-xs text-muted">{hora(a.created_at)}{a.motivo ? ` · Motivo: ${a.motivo}` : ""}</span>
        </div>
      ))}
    </section>
  );
}
