"use client";

import { useState, useTransition } from "react";
import { CarruselCarnes, type ItemCarrusel } from "@/components/carne/carrusel";
import { Carne } from "@/components/carne/carne";
import { entrarDemoInvitado } from "@/lib/acciones/demo-invitados";
import css from "./demo-invitado.module.css";

const CORREO = "demo@prueba.com";
const CODIGO = "123456";

/** Demo para clientes: elegir carné → correo de prueba → código de prueba → adentro. */
export function DemoInvitadoCarrusel({ token, items }: { token: string; items: ItemCarrusel[] }) {
  const [ocupado, iniciar] = useTransition();
  const [elegido, setElegido] = useState<ItemCarrusel | null>(null);
  const [paso, setPaso] = useState<"correo" | "codigo">("correo");
  const [correo, setCorreo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!elegido) {
    return <CarruselCarnes items={items} onElegir={(clave) => { setElegido(items.find((i) => i.clave === clave) ?? null); setPaso("correo"); setError(null); }} />;
  }
  const rol = elegido.clave.replace(/^demo:/, "");
  const enviarCorreo = (e: React.FormEvent) => {
    e.preventDefault();
    if (correo.trim().toLowerCase() !== CORREO) { setError(`En la demo usa el correo ${CORREO}.`); return; }
    setError(null); setPaso("codigo");
  };
  const ingresar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    iniciar(async () => { const r = await entrarDemoInvitado(token, rol, correo, codigo); if (r?.error) setError(r.error); });
  };

  return (
    <div className={css.paso}>
      <div className={css.carne}><Carne datos={elegido.datos} grande /></div>
      <div className={css.form}>
        <button type="button" onClick={() => setElegido(null)} className={css.volver}>← Elegir otro carné</button>
        <div className={css.pista}>
          <strong>Datos de prueba</strong>
          <span>Correo: <code>{CORREO}</code> · Código: <code>{CODIGO}</code></span>
          <button type="button" onClick={() => { if (paso === "correo") setCorreo(CORREO); else setCodigo(CODIGO); }}>Llenar por mí</button>
        </div>
        {paso === "correo" ? (
          <form onSubmit={enviarCorreo} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-muted">Tu correo</span>
              <input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder={CORREO} autoFocus required className={css.campo} />
            </label>
            {error && <p role="alert" className={css.error}>{error}</p>}
            <button type="submit" className={css.boton}>Enviarme el código</button>
            <p className="m-0 text-center text-xs text-muted">En tu cuenta real te llega un código de 6 dígitos al correo.</p>
          </form>
        ) : (
          <form onSubmit={ingresar} className="flex flex-col gap-4">
            <p className="m-0 text-center text-sm text-muted">Escribe el código que enviamos a <strong className="font-medium text-text">{CORREO}</strong>.<br />En la demo siempre es <strong className="font-medium text-text">{CODIGO}</strong>.</p>
            <label className={css.codigo}>
              <span className="sr-only">Código de 6 dígitos</span>
              <input value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus aria-label="Código de 6 dígitos" />
              {Array.from({ length: 6 }, (_, i) => <span key={i} className={`${css.casilla} ${codigo[i] ? css.llena : ""}`} aria-hidden>{codigo[i] ?? ""}</span>)}
            </label>
            {error && <p role="alert" className={css.error}>{error}</p>}
            <button type="submit" className={css.boton} disabled={ocupado || codigo.length < 6}>{ocupado && <span className="giro" aria-hidden />}{ocupado ? "Ingresando…" : "Ingresar"}</button>
            <button type="button" onClick={() => { setPaso("correo"); setCodigo(""); setError(null); }} className={css.volver}>Cambiar correo</button>
          </form>
        )}
      </div>
    </div>
  );
}
