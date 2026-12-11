"use client";

import { useState } from "react";

/** Interruptor de tema: lámpara encendida = modo claro. Guarda la preferencia en una cookie. */
export function LamparaCliente({ inicialOscuro }: { inicialOscuro: boolean }) {
  const [oscuro, setOscuro] = useState(inicialOscuro);
  const etiqueta = oscuro ? "Encender la lámpara · modo claro" : "Apagar la lámpara · modo oscuro";

  function alternar() {
    const nuevo = !oscuro;
    document.documentElement.classList.toggle("dark", nuevo);
    document.cookie = `tema=${nuevo ? "oscuro" : "claro"}; path=/; max-age=31536000; samesite=lax`;
    setOscuro(nuevo);
  }

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={etiqueta}
      title={etiqueta}
      className="flex size-10 items-center justify-center rounded-full border-0 bg-icon-btn text-text transition-shadow"
      style={{ boxShadow: "var(--lamp-glow)" }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2v4M6 13a6 6 0 0 1 12 0zM10 16a2 2 0 0 0 4 0" />
        <path className="dark:hidden" d="M3 9l2 1M21 9l-2 1M5 4l1.5 1.5M19 4l-1.5 1.5" opacity=".7" />
      </svg>
    </button>
  );
}
