"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";

export type EstadoForm = { error?: string; ok?: string; clave?: string } | undefined;

export async function iniciarSesion(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Escribe tu correo y tu contraseña." };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "Correo o contraseña incorrectos." };
  // El dueño de la plataforma entra a su panel (no marca turno).
  const { data: duenio } = await supabase.from("plataforma_admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (duenio) redirect("/plataforma");
  // Marcación de llegada: al iniciar sesión queda registrada la entrada en la sede
  // (si la persona no la desmarcó y la empresa lo tiene activo). Si falla, no impide entrar.
  if (form.get("marcar") === "on") {
    const { data: emp } = await supabase.from("empresas").select("marcar_al_ingresar").maybeSingle();
    if (emp?.marcar_al_ingresar) {
      const sede = (await cookies()).get("sede")?.value ?? null;
      await supabase.rpc("marcar_entrada", { p_sede: sede, p_origen: "login" });
    }
  }
  redirect("/inicio");
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}
