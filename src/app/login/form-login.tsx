"use client";

import { useActionState } from "react";
import { Boton, Campo } from "@/components/ui";
import { iniciarSesion } from "@/lib/acciones/auth";

export function FormLogin() {
  const [estado, accion, enviando] = useActionState(iniciarSesion, undefined);
  return (
    <form action={accion} className="flex flex-col gap-4">
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        <Campo etiqueta="Correo" name="email" type="email" autoComplete="username" required placeholder="tu@correo.com"
          icono="M4 6h16v12H4zM4 7l8 6 8-6" />
        <Campo etiqueta="Contraseña" name="password" type="password" autoComplete="current-password" required placeholder="••••••••"
          icono="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4" />
      </div>
      {estado?.error && <p role="alert" className="m-0 text-sm text-bad-fg">{estado.error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="marcar" defaultChecked className="size-4 accent-[var(--teal)]" />
          Registrar mi hora de llegada
        </label>
        <Boton type="submit" disabled={enviando}>{enviando ? "Ingresando…" : "Ingresar"}</Boton>
      </div>
    </form>
  );
}
