// Variables de Supabase limpias de espacios o saltos de línea (frecuentes al pegar secretos en la consola).
const limpio = (v: string | undefined) => (v ?? "").trim();

export const SUPABASE_URL = limpio(process.env.NEXT_PUBLIC_SUPABASE_URL);
export const SUPABASE_ANON_KEY = limpio(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/** Solo en el servidor. */
export function llaveServicio() {
  return limpio(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Describe la forma de una llave sin revelarla, para diagnosticar la instalación. */
export function formaLlave(v: string) {
  if (!v) return "vacía";
  if (v.startsWith("sb_secret_")) return "secreta nueva (sb_secret_…)";
  if (v.startsWith("sb_publishable_")) return "publicable (sb_publishable_…): esta NO sirve como llave de servicio";
  if (v.startsWith("eyJ")) {
    try {
      const rol = JSON.parse(Buffer.from(v.split(".")[1], "base64url").toString()).role;
      return `JWT clásica, rol "${rol}"`;
    } catch { return "JWT ilegible"; }
  }
  return "formato desconocido";
}
