"use client";

import { useState } from "react";
import { formatoCOP } from "@/components/ui";

/** Sugiere el precio de una pieza: gramos × precio del metal + hechura. */
export function CalculadoraPrecio({ metales }: { metales: { clave: string; nombre: string; precio_gramo: number }[] }) {
  const [clave, setClave] = useState(metales.find((m) => m.clave === "oro18")?.clave ?? metales[0]?.clave ?? "");
  const [hechura, setHechura] = useState(25);
  const metal = metales.find((m) => m.clave === clave);

  function usar() {
    const peso = Number((document.getElementById("peso_gramos") as HTMLInputElement | null)?.value.replace(",", ".") || 0);
    const precio = Math.round((peso * (metal?.precio_gramo ?? 0) * (1 + hechura / 100)) / 1000) * 1000;
    const campo = document.getElementById("precio") as HTMLInputElement | null;
    if (campo && precio > 0) campo.value = String(precio);
  }

  if (!metales.length) return null;
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-2xl bg-chip p-3 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Metal</span>
        <select value={clave} onChange={(e) => setClave(e.target.value)} className="h-9 rounded-full border border-borde bg-input px-3 text-text">
          {metales.map((m) => <option key={m.clave} value={m.clave}>{m.nombre} · {formatoCOP(m.precio_gramo)}/g</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Hechura %</span>
        <input type="number" value={hechura} min={0} onChange={(e) => setHechura(Number(e.target.value))} className="h-9 w-20 rounded-full border border-borde bg-input px-3 text-text" />
      </label>
      <button type="button" onClick={usar} className="h-9 rounded-full border-0 bg-av px-4 text-av-text">Calcular precio por peso</button>
    </div>
  );
}
