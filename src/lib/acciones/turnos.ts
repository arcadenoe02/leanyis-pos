"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { exigirSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoForm } from "@/lib/acciones/auth";

const limpiar = (m: string) => m.replace(/^.*?ERROR:\s*/, "");

export async function marcarEntrada(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const sede = String(form.get("sede_id") ?? "") || (await cookies()).get("sede")?.value || null;
  const { error } = await supabase.rpc("marcar_entrada", { p_sede: sede, p_origen: "manual" });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/", "layout");
  return { ok: "Entrada registrada. ¡Buen turno!" };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function marcarSalida(_: EstadoForm): Promise<EstadoForm> {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("marcar_salida");
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/", "layout");
  return { ok: "Salida registrada. ¡Hasta mañana!" };
}

const hora = z.string().regex(/^\d{2}:\d{2}$/);
export async function guardarHorario(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const perfil = z.string().uuid().safeParse(form.get("perfil_id"));
  if (!perfil.success) return { error: "Persona no válida" };
  const dias = [1, 2, 3, 4, 5, 6, 7].map((d) => {
    const descanso = form.get(`descanso_${d}`) === "on";
    const entrada = String(form.get(`entrada_${d}`) ?? "");
    const salida = String(form.get(`salida_${d}`) ?? "");
    return { dia: d, descanso, entrada: descanso ? null : entrada, salida: descanso ? null : salida, almuerzo_min: Number(form.get(`almuerzo_${d}`) ?? 60) || 0 };
  });
  for (const d of dias) {
    if (!d.descanso && (!hora.safeParse(d.entrada).success || !hora.safeParse(d.salida).success || d.salida! <= d.entrada!)) {
      return { error: "Revisa las horas: la salida debe ser después de la entrada en cada día de trabajo." };
    }
  }
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("guardar_horario", { p_perfil: perfil.data, p_dias: dias });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/equipo");
  return { ok: `Horario guardado: ${String(Number(data).toFixed(1)).replace(".", ",")} h a la semana.` };
}

export async function decidirExtra(id: string, aprobar: boolean) {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  await supabase.rpc("decidir_hora_extra", { p_id: id, p_aprobar: aprobar, p_nota: null });
  revalidatePath("/equipo");
}

const esquemaCorreccion = z.object({
  turno_id: z.string().uuid().or(z.literal("").transform(() => null)),
  perfil_id: z.string().uuid(),
  sede_id: z.string().uuid(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entrada: hora,
  salida: z.union([z.literal(""), hora]),
  nota: z.string().trim().min(3, "Escribe el motivo de la corrección").max(200),
});

export async function corregirTurno(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirSesion();
  const r = esquemaCorreccion.safeParse(Object.fromEntries(form));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const d = r.data;
  const aISO = (h: string) => `${d.fecha}T${h}:00-05:00`;
  let salida = d.salida ? aISO(d.salida) : null;
  if (salida && d.salida <= d.entrada) salida = new Date(new Date(salida).getTime() + 864e5).toISOString(); // cruza medianoche
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("corregir_turno", {
    p_turno: d.turno_id, p_perfil: d.perfil_id, p_sede: d.sede_id, p_entrada: aISO(d.entrada), p_salida: salida, p_nota: d.nota,
  });
  if (error) return { error: limpiar(error.message) };
  revalidatePath("/equipo");
  return { ok: "Turno guardado." };
}
