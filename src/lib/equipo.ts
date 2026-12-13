import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";

/** Llave del equipo: se guarda solo en el navegador; la base de datos conoce su hash. */
export const COOKIE_EQUIPO = "equipo";
const DURACION = 60 * 60 * 24 * 400; // ~13 meses

export const hashLlave = (llave: string) => createHash("sha256").update(llave).digest("hex");

/** Lee la llave del equipo (null si este navegador aún no tiene). */
export async function llaveEquipo() {
  const v = (await cookies()).get(COOKIE_EQUIPO)?.value;
  return v && /^[0-9a-f]{64}$/.test(v) ? v : null;
}

/** Crea la llave si falta. Solo desde una server action o un route handler. */
export async function asegurarLlaveEquipo() {
  const actual = await llaveEquipo();
  if (actual) return actual;
  const nueva = randomBytes(32).toString("hex");
  (await cookies()).set(COOKIE_EQUIPO, nueva, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DURACION });
  return nueva;
}

/** Descripción corta del navegador y sistema ("Chrome · Windows"). */
export async function navegadorActual() {
  const ua = (await headers()).get("user-agent") ?? "";
  const nav = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  const so = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return so ? `${nav} · ${so}` : nav;
}
