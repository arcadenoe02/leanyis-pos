import "server-only";
import { cookies } from "next/headers";

/** Personas que ya ingresaron en este equipo (para mostrar su carné en el ingreso). Solo en este navegador. */
export type Reciente = { e: string; n: string; r: string; s: string | null; f: string | null; em: { nombre: string; slug: string } | null };
const COOKIE = "recientes";
const MAX = 6;

export async function leerRecientes(): Promise<Reciente[]> {
  try {
    const v = (await cookies()).get(COOKIE)?.value;
    const lista = v ? (JSON.parse(Buffer.from(v, "base64url").toString("utf8")) as Reciente[]) : [];
    return Array.isArray(lista) ? lista.filter((x) => x && typeof x.e === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

async function guardar(lista: Reciente[]) {
  (await cookies()).set(COOKIE, Buffer.from(JSON.stringify(lista.slice(0, MAX))).toString("base64url"), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 180,
  });
}

/** Pone a la persona de primera en la lista. Solo desde server actions. */
export async function recordar(r: Reciente) {
  const lista = (await leerRecientes()).filter((x) => x.e !== r.e);
  await guardar([r, ...lista]);
}

export async function olvidar(i: number) {
  const lista = await leerRecientes();
  await guardar(lista.filter((_, j) => j !== i));
}

/** "la•••@gmail.com" */
export const ocultarCorreo = (e: string) => {
  const [u, d] = e.split("@");
  return `${u.slice(0, 2)}${"•".repeat(Math.max(2, Math.min(5, u.length - 2)))}@${d}`;
};
