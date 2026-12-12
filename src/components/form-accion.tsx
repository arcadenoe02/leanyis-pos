"use client";

import { useActionState, type ReactNode } from "react";
import { Boton, Mensaje } from "@/components/ui";
import type { ComponentProps } from "react";
import type { EstadoForm } from "@/lib/acciones/auth";

type Accion = (prev: EstadoForm, form: FormData) => Promise<EstadoForm>;

/** Formulario con mensaje de éxito/error para una server action. */
export function FormAccion({ accion, children, boton, deshabilitado, className = "", variante }: {
  accion: Accion; children: ReactNode; boton: string; deshabilitado?: boolean; className?: string; variante?: ComponentProps<typeof Boton>["variante"];
}) {
  const [estado, enviar, enviando] = useActionState(accion, undefined);
  return (
    <form action={enviar} className={`flex flex-col gap-4 ${className}`}>
      <fieldset disabled={deshabilitado} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">{children}</fieldset>
      {estado?.error && <Mensaje tono="bad">{estado.error}</Mensaje>}
      {estado?.ok && (
        <Mensaje tono="ok">
          {estado.ok}
          {estado.clave && <code className="ml-2 select-all rounded-lg bg-surface px-2 py-0.5 font-mono text-text">{estado.clave}</code>}
        </Mensaje>
      )}
      <div className="flex justify-end">
        <Boton type="submit" variante={variante} disabled={enviando || deshabilitado}>{enviando ? "Guardando…" : boton}</Boton>
      </div>
    </form>
  );
}
