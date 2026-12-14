"use client";

import type { ButtonHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";

type Variante = "primario" | "fantasma" | "oscuro" | "peligro";
const VARIANTES: Record<Variante, string> = {
  primario: "border-0 bg-teal text-white font-medium hover:bg-teal-hover",
  fantasma: "border border-ghost-border bg-ghost text-text hover:bg-chip",
  oscuro: "border-0 bg-av text-av-text font-medium",
  peligro: "border-0 bg-bad-bg text-bad-fg font-medium",
};

/** Botón con presión al tocar; si envía un formulario, muestra un giro y se bloquea mientras trabaja. */
export function Boton({ variante = "primario", className, children, disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  const { pending } = useFormStatus();
  const trabajando = pending && (props.type ?? "submit") === "submit";
  return (
    <button
      {...props}
      disabled={disabled || trabajando}
      aria-busy={trabajando || undefined}
      className={[
        "inline-flex h-[42px] items-center justify-center gap-2 rounded-full px-[18px] text-sm transition-[background-color,transform,opacity] duration-150 active:scale-[0.96] disabled:cursor-progress disabled:opacity-80",
        VARIANTES[variante], className,
      ].filter(Boolean).join(" ")}
    >
      {trabajando && <span className="giro" aria-hidden />}
      {children}
    </button>
  );
}
