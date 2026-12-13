"use client";

import { useActionState } from "react";
import { FormAccion } from "@/components/form-accion";
import { Boton, Campo } from "@/components/ui";
import { activarAutenticador, prepararAutenticador } from "@/lib/acciones/equipos";

/** Paso a paso para vincular Google o Microsoft Authenticator. */
export function Vincular({ activo }: { activo: boolean }) {
  const [estado, preparar, preparando] = useActionState(prepararAutenticador, undefined);
  if (!estado?.qr) {
    return (
      <form action={preparar} className="flex flex-col gap-2">
        {estado?.error && <p className="m-0 text-sm text-bad-fg">{estado.error}</p>}
        <Boton type="submit" disabled={preparando} className="self-start">
          {preparando ? "Preparando…" : activo ? "Vincular otro celular" : "Vincular mi app"}
        </Boton>
      </form>
    );
  }
  return (
    <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
      <div className="flex flex-col items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={estado.qr} alt="Código QR para la app autenticadora" width={220} height={220} className="rounded-2xl bg-white p-2" />
        <span className="text-center text-xs text-muted">¿No puedes escanear? Escribe esta clave:</span>
        <code className="select-all rounded-lg bg-chip px-2 py-1 text-center font-mono text-xs tracking-[0.08em]">{estado.secreto}</code>
      </div>
      <div className="flex flex-col gap-3 text-sm">
        <ol className="m-0 flex flex-col gap-1.5 pl-5 text-muted">
          <li>Abre Google Authenticator o Microsoft Authenticator.</li>
          <li>Toca <strong className="font-medium text-text">+</strong> y escanea el código.</li>
          <li>Escribe aquí el código de 6 dígitos que aparece.</li>
        </ol>
        <FormAccion accion={activarAutenticador} boton="Activar" className="!gap-3">
          <Campo etiqueta="Código de la app" name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required placeholder="000000" />
        </FormAccion>
      </div>
    </div>
  );
}
