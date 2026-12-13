"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { esPlataformaAdmin } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

const rol = z.enum(["superadmin", "admin", "asesor", "contador"]);

/** El dueño de la plataforma entra a la empresa demo con el rol indicado (la base de datos lo valida). */
export async function entrarDemo(rolElegido: string) {
  if (!(await esPlataformaAdmin())) redirect("/login");
  const r = rol.safeParse(rolElegido);
  if (!r.success) redirect("/plataforma");
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("entrar_demo", { p_rol: r.data });
  if (error) {
    console.error("[demo] no se pudo entrar:", error.message);
    redirect("/plataforma/demo?error=1");
  }
  revalidatePath("/", "layout");
  redirect("/inicio");
}
