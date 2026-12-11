"use client";

/** Error que tumba el diseño completo: página mínima con el código del error. */
export default function ErrorGlobal({ error, retry }: { error: unknown; retry: () => void }) {
  const e = error instanceof Error ? (error as Error & { digest?: string }) : null;
  return (
    <html lang="es">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#E2E5E3", color: "#1B1F1E", padding: 24 }}>
        <div style={{ maxWidth: 560, margin: "96px auto", background: "#fff", borderRadius: 28, padding: 32 }}>
          <h1 style={{ fontWeight: 300, marginTop: 0 }}>Algo salió mal</h1>
          <p>La página no pudo cargar. Si se repite, envía una captura de este recuadro.</p>
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all", background: "#EEF0EF", padding: 12, borderRadius: 14, fontSize: 12 }}>
            {e?.digest ? `Código: ${e.digest}\n` : ""}{e?.message ?? String(error)}
          </pre>
          <button type="button" onClick={() => retry()} style={{ background: "#1F5C58", color: "#fff", border: 0, borderRadius: 999, padding: "10px 20px" }}>Reintentar</button>{" "}
          <a href="/login" style={{ color: "#1F5C58" }}>Ir a iniciar sesión</a>
        </div>
      </body>
    </html>
  );
}
