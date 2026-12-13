"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { asegurarLlaveEquipo } from "@/lib/equipo";
import { verificarTotp } from "@/lib/totp";
import { leerRecientes, ocultarCorreo, olvidar, recordar } from "@/lib/recientes";

export type EstadoForm = { error?: string; ok?: string; clave?: string } | undefined;

const ROLES = ["superadmin", "admin", "asesor", "contador"] as const;
const NOMBRE_ROL: Record<string, string> = { superadmin: "Superadministrador(a)", admin: "Administrador(a)", asesor: "Asesor(a) de venta", contador: "Contador(a)" };
/** Correo escrito, o el de un carné de este equipo (el navegador nunca recibe el correo completo). */
async function correoDe(form: FormData) {
  const i = form.get("recordado");
  if (i !== null && i !== "") return (await leerRecientes())[Number(i)]?.e ?? "";
  return String(form.get("email") ?? "").trim().toLowerCase();
}
const rolDe = (form: FormData) => {
  const r = String(form.get("rol") ?? "");
  return (ROLES as readonly string[]).includes(r) ? r : null;
};
const correoValido = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length <= 200;

/** Registra el intento y dice si ya hubo demasiados en 15 minutos. */
async function demasiadosIntentos(correo: string, metodo: string, max: number) {
  const admin = crearClienteAdmin();
  const desde = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count } = await admin.from("intentos_ingreso").select("id", { count: "exact", head: true })
    .eq("correo", correo).eq("metodo", metodo).eq("exito", false).gte("created_at", desde);
  return (count ?? 0) >= max;
}
async function anotarIntento(correo: string, metodo: string, exito: boolean) {
  await crearClienteAdmin().from("intentos_ingreso").insert({ correo, metodo, exito });
}

/** Lo que pasa después de comprobar la identidad: tarjeta correcta, equipo y hora de llegada. */
type Cliente = Awaited<ReturnType<typeof crearClienteServidor>>;
async function despuesDeIngresar(supabase: Cliente, rolElegido: string | null, marcar: boolean): Promise<EstadoForm> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "No se pudo iniciar la sesión. Intenta de nuevo." };
  await asegurarLlaveEquipo();

  // El dueño de la plataforma entra a su panel (no marca turno).
  const { data: duenio } = await supabase.from("plataforma_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (duenio) redirect("/plataforma");

  const { data: perfil } = await supabase.from("perfiles")
    .select("nombre, rol, activo, foto, sedes(nombre), empresas(nombre, slug)").eq("id", user.id).maybeSingle();
  if (!perfil?.activo) {
    await supabase.auth.signOut();
    return { error: "Tu usuario no tiene un perfil activo. Pide a la administración que te habilite." };
  }
  if (rolElegido && perfil.rol !== rolElegido) {
    await supabase.auth.signOut();
    return { error: `Esta cuenta es de ${NOMBRE_ROL[perfil.rol] ?? perfil.rol}. Vuelve y elige esa tarjeta.` };
  }
  // Su carné queda en este equipo para el próximo ingreso
  const sede = perfil.sedes as unknown as { nombre: string } | null;
  const emp = perfil.empresas as unknown as { nombre: string; slug: string } | null;
  await recordar({ e: (user.email ?? "").toLowerCase(), n: perfil.nombre, r: perfil.rol, s: sede?.nombre ?? null, f: perfil.foto ?? null, em: emp });

  // Marcación de llegada (si la empresa lo tiene activo). Si falla, no impide entrar.
  if (marcar) {
    const { data: emp } = await supabase.from("empresas").select("marcar_al_ingresar").maybeSingle();
    if (emp?.marcar_al_ingresar) {
      const sede = (await cookies()).get("sede")?.value ?? null;
      await supabase.rpc("marcar_entrada", { p_sede: sede, p_origen: "login" });
    }
  }
  redirect("/inicio");
}

/** Con contraseña (dueño de la plataforma y respaldo mientras se configura el correo). */
export async function iniciarSesion(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const email = await correoDe(form);
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Escribe tu correo y tu contraseña." };
  if (await demasiadosIntentos(email, "clave", 8)) return { error: "Demasiados intentos. Espera 15 minutos." };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  await anotarIntento(email, "clave", !error && !!data.user);
  if (error || !data.user) return { error: "Correo o contraseña incorrectos." };
  return despuesDeIngresar(supabase, rolDe(form), form.get("marcar") === "on");
}

/** Envía un código de 6 dígitos al correo (vence en 10 minutos). */
export async function enviarCodigo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const email = await correoDe(form);
  if (!correoValido(email)) return { error: "Escribe un correo válido." };
  if (await demasiadosIntentos(email, "envio", 5)) return { error: "Ya enviamos varios códigos. Espera unos minutos e intenta de nuevo." };
  await anotarIntento(email, "envio", false);
  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  // Mismo mensaje exista o no la cuenta, para no revelar quién está registrado.
  if (error && !/signups not allowed|user not found/i.test(error.message)) {
    if (/rate|seconds/i.test(error.message)) return { error: "Espera un minuto antes de pedir otro código." };
    return { error: "No pudimos enviar el código. Intenta de nuevo o usa tu app autenticadora." };
  }
  return { ok: form.get("recordado") ? ocultarCorreo(email) : email };
}

/** Quita un carné de este equipo. */
export async function olvidarReciente(i: number) {
  await olvidar(i);
}

/** Comprueba el código que llegó al correo. */
export async function verificarCodigo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const email = await correoDe(form);
  const token = String(form.get("codigo") ?? "").replace(/\D/g, "");
  if (token.length !== 6) return { error: "Escribe los 6 dígitos del código." };
  if (await demasiadosIntentos(email, "codigo", 6)) return { error: "Demasiados intentos. Pide un código nuevo en 15 minutos." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  await anotarIntento(email, "codigo", !error);
  if (error) return { error: "El código no es válido o ya venció. Revisa el correo o pide uno nuevo." };
  return despuesDeIngresar(supabase, rolDe(form), form.get("marcar") === "on");
}

/** Ingreso con el código de Google o Microsoft Authenticator. */
export async function ingresarConApp(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const email = await correoDe(form);
  const codigo = String(form.get("codigo") ?? "").replace(/\D/g, "");
  const generico = { error: "Código incorrecto, o esta cuenta no tiene la app autenticadora activada." };
  if (!correoValido(email) || codigo.length !== 6) return { error: "Escribe tu correo y los 6 dígitos de la app." };
  if (await demasiadosIntentos(email, "app", 5)) return { error: "Demasiados intentos. Espera 15 minutos." };

  const admin = crearClienteAdmin();
  const { data: userId } = await admin.rpc("usuario_por_correo", { p_correo: email });
  const { data: aut } = userId
    ? await admin.from("autenticadores").select("secreto, activo, ultimo_paso").eq("user_id", userId as string).maybeSingle()
    : { data: null };
  const paso = aut?.activo ? verificarTotp(aut.secreto, codigo) : null;
  if (!userId || !aut?.activo || paso === null || paso <= Number(aut.ultimo_paso)) {
    await anotarIntento(email, "app", false);
    return generico;
  }
  await admin.from("autenticadores").update({ ultimo_paso: paso }).eq("user_id", userId as string);

  // Crea la sesión sin enviar correo: enlace de un solo uso que se canjea aquí mismo.
  const { data: enlace, error: e1 } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = enlace?.properties?.hashed_token;
  if (e1 || !tokenHash) return { error: "No se pudo iniciar la sesión. Intenta de nuevo." };
  const supabase = await crearClienteServidor();
  const { error: e2 } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  await anotarIntento(email, "app", !e2);
  if (e2) return { error: "No se pudo iniciar la sesión. Intenta de nuevo." };
  return despuesDeIngresar(supabase, rolDe(form), form.get("marcar") === "on");
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}
