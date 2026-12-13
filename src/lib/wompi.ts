import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Wompi (Bancolombia): Web Checkout + eventos.
 * - Checkout: https://checkout.wompi.co/p/ con firma de integridad
 *   SHA256(referencia + monto_en_centavos + moneda + secreto_integridad).
 * - Eventos: checksum = SHA256(valores de signature.properties concatenados + timestamp + secreto_eventos).
 * Docs: https://docs.wompi.co/docs/colombia/widget-checkout-web/ y /eventos/
 */
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Sin `llaves` usa las de la plataforma (mensualidades); con ellas, las de la joyería (tienda). */
export function urlCheckout(p: {
  referencia: string; montoCentavos: number; redireccion: string; email?: string; nombre?: string; telefono?: string;
  llaves?: { publica: string; integridad: string };
}) {
  const llave = p.llaves?.publica ?? process.env.WOMPI_PUBLIC_KEY;
  const secreto = p.llaves?.integridad ?? process.env.WOMPI_INTEGRITY_SECRET;
  if (!llave || !secreto) throw new Error("Faltan las llaves de Wompi en las variables de entorno.");
  const firma = sha256(`${p.referencia}${p.montoCentavos}COP${secreto}`);
  const q = new URLSearchParams({
    "public-key": llave,
    currency: "COP",
    "amount-in-cents": String(p.montoCentavos),
    reference: p.referencia,
    "signature:integrity": firma,
    "redirect-url": p.redireccion,
  });
  if (p.email) q.set("customer-data:email", p.email);
  if (p.nombre) q.set("customer-data:full-name", p.nombre);
  if (p.telefono) q.set("customer-data:phone-number", p.telefono);
  return `https://checkout.wompi.co/p/?${q.toString()}`;
}

type EventoWompi = {
  event: string;
  data: { transaction?: { id: string; status: string; amount_in_cents: number; reference: string; currency: string } } & Record<string, unknown>;
  signature: { properties: string[]; checksum: string };
  timestamp: number;
};

export function verificarEvento(cuerpo: unknown, secretoEventos?: string): EventoWompi | null {
  const secreto = secretoEventos ?? process.env.WOMPI_EVENTS_SECRET;
  const ev = cuerpo as EventoWompi;
  if (!secreto || !ev?.signature?.properties || !ev.signature.checksum) return null;
  const valor = (ruta: string) =>
    ruta.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), ev.data);
  const base = ev.signature.properties.map((p) => String(valor(p) ?? "")).join("") + ev.timestamp + secreto;
  const esperado = Buffer.from(sha256(base));
  const recibido = Buffer.from(String(ev.signature.checksum).toLowerCase());
  if (esperado.length !== recibido.length || !timingSafeEqual(esperado, recibido)) return null;
  return ev;
}

/** Referencia: LNY.<empresa>.<meses>.<marca de tiempo> */
export const crearReferencia = (empresaId: string, meses: number) => `LNY.${empresaId}.${meses}.${Date.now()}`;
export function leerReferencia(ref: string) {
  const [pre, empresaId, meses] = ref.split(".");
  if (pre !== "LNY" || !empresaId || !meses) return null;
  return { empresaId, meses: Number(meses) };
}

/** Subida de plan con prorrateo: LNYP.<empresa>.<plan>.<marca de tiempo> */
export const referenciaSubida = (empresaId: string, planId: string) => `LNYP.${empresaId}.${planId}.${Date.now()}`;
export function leerReferenciaSubida(ref: string) {
  const [pre, empresaId, planId] = ref.split(".");
  if (pre !== "LNYP" || !/^[0-9a-f-]{36}$/.test(empresaId ?? "") || !/^[a-z0-9-]{2,30}$/.test(planId ?? "")) return null;
  return { empresaId, planId };
}

// ---------- Tienda en línea (llaves de cada joyería) ----------
/** Referencia: TND.<pedido>.<marca de tiempo> */
export const referenciaPedido = (pedidoId: string) => `TND.${pedidoId}.${Date.now()}`;
export function leerReferenciaPedido(ref: string) {
  const [pre, pedidoId] = ref.split(".");
  return pre === "TND" && /^[0-9a-f-]{36}$/.test(pedidoId ?? "") ? pedidoId : null;
}
const apiWompi = (llavePublica: string) => (llavePublica.startsWith("pub_prod_") ? "https://production.wompi.co/v1" : "https://sandbox.wompi.co/v1");

export type TransaccionWompi = { id: string; status: string; amount_in_cents: number; reference: string; currency: string };
/** Consulta la transacción directamente a Wompi (fuente confiable, no la URL de retorno). */
export async function consultarTransaccion(llavePublica: string, id: string): Promise<TransaccionWompi | null> {
  if (!/^[\w-]{5,64}$/.test(id)) return null;
  try {
    const r = await fetch(`${apiWompi(llavePublica)}/transactions/${encodeURIComponent(id)}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    return ((await r.json()) as { data?: TransaccionWompi }).data ?? null;
  } catch {
    return null;
  }
}

/** ¿La plataforma ya tiene sus llaves de Wompi para cobrar la mensualidad? */
export const wompiPlataformaActivo = () => !!(process.env.WOMPI_PUBLIC_KEY && process.env.WOMPI_INTEGRITY_SECRET);
