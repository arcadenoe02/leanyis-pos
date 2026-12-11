"use client";

import { useTransition } from "react";
import { cambiarSede } from "@/lib/acciones/ventas";

export function SelectorSede({ actual, opciones, fija }: { actual: string | null; opciones: { id: string; nombre: string }[]; fija: boolean }) {
  const [pendiente, iniciar] = useTransition();
  if (fija || opciones.length < 2) {
    return (
      <span className="flex h-[42px] items-center gap-2 rounded-full border border-ghost-border bg-ghost px-4 text-[13px]">
        <span className="text-muted">Sede</span><span className="font-medium">{opciones.find((o) => o.id === actual)?.nombre ?? "—"}</span>
      </span>
    );
  }
  return (
    <label className="flex h-[42px] items-center gap-2 rounded-full border border-ghost-border bg-ghost pl-4 pr-2 text-[13px]">
      <span className="text-muted">Sede</span>
      <select
        value={actual ?? ""}
        disabled={pendiente}
        onChange={(e) => iniciar(() => cambiarSede(e.target.value))}
        className="h-8 rounded-full border-0 bg-transparent font-medium text-text outline-none"
      >
        {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
      </select>
    </label>
  );
}
