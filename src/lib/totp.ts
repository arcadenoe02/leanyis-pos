import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Códigos de 6 dígitos que cambian cada 30 s (RFC 6238), compatibles con Google y Microsoft Authenticator.
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(buf: Buffer) {
  let bits = 0, valor = 0, salida = "";
  for (const b of buf) {
    valor = (valor << 8) | b; bits += 8;
    while (bits >= 5) { salida += ALFABETO[(valor >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) salida += ALFABETO[(valor << (5 - bits)) & 31];
  return salida;
}
function desdeBase32(texto: string) {
  const limpio = texto.replace(/=+$/, "").toUpperCase();
  let bits = 0, valor = 0; const bytes: number[] = [];
  for (const c of limpio) {
    const i = ALFABETO.indexOf(c);
    if (i < 0) continue;
    valor = (valor << 5) | i; bits += 5;
    if (bits >= 8) { bytes.push((valor >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(bytes);
}

export const nuevoSecreto = () => base32(randomBytes(20));

function codigoEnPaso(secreto: string, paso: number) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const h = createHmac("sha1", desdeBase32(secreto)).update(contador).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

/** Devuelve el paso de tiempo que coincide (tolera ±30 s), o null. */
export function verificarTotp(secreto: string, codigo: string, ahora = Date.now()): number | null {
  if (!/^\d{6}$/.test(codigo)) return null;
  const paso = Math.floor(ahora / 30_000);
  for (const d of [0, -1, 1]) {
    const esperado = Buffer.from(codigoEnPaso(secreto, paso + d));
    if (timingSafeEqual(esperado, Buffer.from(codigo))) return paso + d;
  }
  return null;
}

export const urlOtpauth = (secreto: string, cuenta: string, emisor: string) =>
  `otpauth://totp/${encodeURIComponent(`${emisor}:${cuenta}`)}?secret=${secreto}&issuer=${encodeURIComponent(emisor)}&algorithm=SHA1&digits=6&period=30`;
