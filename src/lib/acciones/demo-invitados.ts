"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esPlataformaAdmin } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";
import { CODIGO_DEMO, CORREO_DEMO, COOKIE_DEMO, ROLES_DEMO, anotarUso, crearInvitacion, cuentaInvitado, invitacionValida, type RolDemo } from "@/lib/demo-invitados";
import type { EstadoForm } from "@/lib/acciones/auth";

const URL_APP = () => (process.env.NEXT_PUBLIC_APP_URL ?? "https://leanyis-pos--leanyis.us-east4.hosted.app").trim().replace(/\/$/, "");

/** El dueño crea un enlace de invitación a la demo. */
export async function crearInvitacionDemo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  if (!(await esPlataformaAdmin())) return { error: "Solo el dueño de la plataforma." };
  const r = z.object({ nombre: z.string().trim().min(2, "Escribe para quién es").max(60), dias: z.coerce.number().int().min(1).max(60) })
    .safeParse({ nombre: form.get("nombre"), dias: form.get("dias") || 7 });
  if (!r.success) return { error: r.error.issues[0]?.message };
  const token = await crearInvitacion(r.data.nombre, r.data.dias);
  revalidatePath("/plataforma");
  return { ok: `Enlace listo para ${r.data.nombre}. Cópialo y envíaselo:`, clave: `${URL_APP()}/demo/${token}` };
}

export async function revocarInvitacionDemo(id: string) {
  if (!(await esPlataformaAdmin())) return;
  await crearClienteAdmin().from("invitaciones_demo").update({ revocada: true }).eq("id", id);
  revalidatePath("/plataforma");
}

/** Quien tiene el enlace entra a la demo con el rol elegido y el correo y código de prueba. */
export async function entrarDemoInvitado(token: string, rol: string, correo: string, codigo: string): Promise<{ error?: string }> {
  let inv: Awaited<ReturnType<typeof invitacionValida>>;
  try {
    inv = await invitacionValida(token);
  } catch (e) {
    console.error("[demo]", e);
    return { error: "El sistema no responde en este momento. Espera un minuto e intenta de nuevo." };
  }
  if (!inv) redirect("/demo/vencido");
  if (correo.trim().toLowerCase() !== CORREO_DEMO) return { error: `En la demo el correo es ${CORREO_DEMO}.` };
  if (codigo.trim() !== CODIGO_DEMO) return { error: `Código incorrecto. En la demo el código es ${CODIGO_DEMO}.` };
  if (!ROLES_DEMO.includes(rol as RolDemo)) redirect(`/demo/${token}`);
  const email = await cuentaInvitado(rol as RolDemo);
  const { data: enlace } = await crearClienteAdmin().auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = enlace?.properties?.hashed_token;
  if (!tokenHash) redirect(`/demo/${token}?error=1`);
  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (error) redirect(`/demo/${token}?error=1`);
  (await cookies()).set(COOKIE_DEMO, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 60 });
  await anotarUso(inv.id, inv.usos);
  revalidatePath("/", "layout");
  redirect("/inicio");
}
