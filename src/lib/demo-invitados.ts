import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export type RolDemo = "superadmin" | "admin" | "asesor" | "contador";
export const ROLES_DEMO: RolDemo[] = ["superadmin", "admin", "asesor", "contador"];
export const COOKIE_DEMO = "demo_inv";
/** Datos de ingreso de prueba: solo sirven en la página de la demo con un enlace válido. */
export const CORREO_DEMO = "demo@prueba.com";
export const CODIGO_DEMO = "123456";
const NOMBRES: Record<RolDemo, string> = {
  superadmin: "Valentina Ortiz", admin: "Andrés Mejía", asesor: "Camila Rojas", contador: "Julián Pardo",
};

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function crearInvitacion(nombre: string, dias: number) {
  const token = randomBytes(18).toString("base64url");
  const { error } = await crearClienteAdmin().from("invitaciones_demo").insert({
    token_hash: hash(token), nombre, expira_at: new Date(Date.now() + dias * 864e5).toISOString(),
  });
  if (error) throw new Error(error.message);
  return token;
}

/** La invitación si existe, no está revocada ni vencida. Lanza si la base de datos no responde: eso no es un enlace vencido. */
export async function invitacionValida(token: string | undefined | null) {
  if (!token || !/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const { data, error } = await crearClienteAdmin().from("invitaciones_demo").select("id, nombre, expira_at, revocada, usos")
    .eq("token_hash", hash(token)).maybeSingle();
  if (error) throw new Error(`No se pudo revisar la invitación: ${error.message}`);
  if (!data || data.revocada || new Date(data.expira_at).getTime() < Date.now()) return null;
  return data;
}

/** Correo de la cuenta de invitado de un rol; la crea (con su perfil en la demo) si no existe. */
export async function cuentaInvitado(rol: RolDemo): Promise<string> {
  const admin = crearClienteAdmin();
  const { data: demo } = await admin.from("empresas").select("id").eq("es_demo", true).order("id").limit(1).maybeSingle();
  if (!demo) throw new Error("No existe la empresa demo");
  const { data: fila } = await admin.from("demo_invitados").select("user_id").eq("rol", rol).maybeSingle();
  let userId = fila?.user_id as string | undefined;
  let email = `invitado-${rol}@demo.m-ideas.app`;
  if (userId) {
    const { data: u } = await admin.auth.admin.getUserById(userId);
    if (u.user?.email) email = u.user.email; else userId = undefined;
  }
  if (!userId) {
    const { data: creado, error } = await admin.auth.admin.createUser({ email, password: randomBytes(24).toString("base64url"), email_confirm: true });
    if (error || !creado.user) throw new Error(error?.message ?? "No se pudo crear el invitado");
    userId = creado.user.id;
    await admin.from("demo_invitados").upsert({ rol, user_id: userId });
  }
  const { data: sede } = rol === "superadmin" ? { data: null } :
    await admin.from("sedes").select("id").eq("empresa_id", demo.id).eq("activa", true).order("created_at").limit(1).maybeSingle();
  const { error: ep } = await admin.from("perfiles").upsert({
    id: userId, empresa_id: demo.id, nombre: NOMBRES[rol], rol, sede_id: sede?.id ?? null, activo: true, foto: `/demo/avatares/${rol}.svg`,
  });
  if (ep) throw new Error(ep.message);
  return email;
}

export async function anotarUso(id: string, usos: number) {
  await crearClienteAdmin().from("invitaciones_demo").update({ usos: usos + 1, ultimo_uso: new Date().toISOString() }).eq("id", id);
}
