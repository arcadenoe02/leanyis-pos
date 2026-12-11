import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, llaveServicio } from "./config";

/**
 * Cliente con la llave de servicio: SALTA RLS.
 * Úsalo solo después de verificar permisos en el servidor (crear usuarios, webhooks de pago).
 */
export function crearClienteAdmin() {
  return createClient(SUPABASE_URL, llaveServicio(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
