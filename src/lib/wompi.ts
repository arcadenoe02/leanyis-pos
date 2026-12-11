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

export function urlCheckout(p: { referencia: string; montoCentavos: number; redireccion: string; email?: string }) {
  const llave = process.env.WOMPI_PUBLIC_KEY;
  const secreto = process.env.WOMPI_INTEGRITY_SECRET;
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
  return `https://checkout.wompi.co/p/?${q.toString()}`;
}

type EventoWompi = {
  event: string;
  data: { transaction?: { id: string; status: string; amount_in_cents: number; reference: string; currency: string } } & Record<string, unknown>;
  signature: { properties: string[]; checksum: string };
  timestamp: number;
};

export function verificarEvento(cuerpo: unknown): EventoWompi | null {
  const secreto = process.env.WOMPI_EVENTS_SECRET;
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
