"use client";

import { useEffect } from "react";

/** Error en cualquier página: muestra el código para buscarlo en Registros de Firebase. */
export default function ErrorPagina({ error, retry }: { error: unknown; retry: () => void }) {
  const e = error instanceof Error ? (error as Error & { digest?: string }) : null;
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="mx-auto mt-24 flex max-w-[560px] flex-col gap-4 rounded-[32px] border border-borde bg-panel p-8 shadow-suave">
      <h1 className="m-0 text-2xl font-light">Algo salió mal</h1>
      <p className="m-0 text-sm text-muted">La página no pudo cargar. Si se repite, envía una captura de este recuadro.</p>
      <code className="block whitespace-pre-wrap break-all rounded-2xl bg-chip px-3 py-2 text-xs">
        {e?.digest ? `Código: ${e.digest}\n` : ""}{e?.message ?? String(error)}
      </code>
      <div className="flex gap-2">
        <button type="button" onClick={() => retry()} className="h-10 rounded-full bg-teal px-5 text-sm text-white">Reintentar</button>
        <a href="/login" className="inline-flex h-10 items-center rounded-full border border-borde px-5 text-sm text-text no-underline">Ir a iniciar sesión</a>
      </div>
    </div>
  );
}
