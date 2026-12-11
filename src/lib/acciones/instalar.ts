"use server";

import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "./auth";

const esquema = z.object({
  clave_instalacion: z.string().min(1, "Escribe la clave de instalación"),
  nombre: z.string().trim().min(3, "Escribe tu nombre"),
  email: z.string().trim().toLowerCase().email("Correo no válido"),
  password: z.string().min(10, "La contraseña debe tener al menos 10 caracteres"),
});

function igual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Crea el primer dueño de la plataforma. Solo funciona una vez y con INSTALACION_CLAVE. */
export async function instalar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const esperada = process.env.INSTALACION_CLAVE;
  if (!esperada) return { error: "Falta la variable INSTALACION_CLAVE en el servidor." };
  const r = esquema.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  if (!igual(r.data.clave_instalacion, esperada)) return { error: "La clave de instalación no coincide." };

  try {
    const admin = crearClienteAdmin();
    const { data: libre, error: e0 } = await admin.rpc("plataforma_sin_dueno");
    if (e0) return { error: `No se pudo consultar la base de datos: ${e0.message}` };
    if (!libre) return { error: "La plataforma ya tiene dueño. Ingresa desde la página de inicio de sesión." };

    const { data: u, error } = await admin.auth.admin.createUser({ email: r.data.email, password: r.data.password, email_confirm: true, user_metadata: { nombre: r.data.nombre } });
    if (error || !u.user) return { error: error?.message ?? "No se pudo crear el usuario." };
    const { error: e2 } = await admin.from("plataforma_admins").insert({ user_id: u.user.id });
    if (e2) { await admin.auth.admin.deleteUser(u.user.id); return { error: e2.message }; }

    const supabase = await crearClienteServidor();
    const { error: e3 } = await supabase.auth.signInWithPassword({ email: r.data.email, password: r.data.password });
    if (e3) {
      console.error("[instalar] cuenta creada pero el inicio de sesión falló:", e3.message);
      return { ok: "Cuenta creada. Ahora ingresa desde la página de inicio de sesión." };
    }
  } catch (e) {
    console.error("[instalar] error inesperado:", e);
    return { error: `Error inesperado: ${e instanceof Error ? e.message : String(e)}` };
  }
  redirect("/plataforma");
}
