import Link from "next/link";
import type { Sesion } from "@/lib/sesion";
import { formatoFecha } from "@/components/ui";

/** Aviso escalonado de la mensualidad. */
export function BannerSuscripcion({ sesion }: { sesion: Sesion }) {
  const rol = sesion.perfil.rol;
  const s = sesion.suscripcion;
  const esDueña = rol === "superadmin";
  // La superadministradora y el administrador ya ven la barra del plan
  if (s && (rol === "superadmin" || rol === "admin")) return null;

  let texto: string | null = null;
  let grave = false;

  if (!sesion.puedeEscribir) {
    grave = true;
    texto = esDueña
      ? "El sistema está en modo solo lectura porque la mensualidad no está al día. Puedes consultar y exportar tu información; al pagar se reactiva al instante."
      : "El sistema está en modo solo lectura: puedes consultar, pero no registrar ventas ni cambios. Avisa a la administración.";
  } else if (s && esDueña && s.estado === "por_vencer") {
    texto = s.dias_restantes === 0
      ? "Tu mensualidad vence hoy."
      : `Tu mensualidad vence en ${s.dias_restantes} día${s.dias_restantes === 1 ? "" : "s"} (${formatoFecha(s.pagado_hasta)}).`;
  } else if (s && esDueña && s.estado === "gracia") {
    texto = `La mensualidad venció el ${formatoFecha(s.pagado_hasta)}. Tienes hasta el ${formatoFecha(s.fin_gracia)} para pagar antes de pasar a solo lectura.`;
  }
  if (!texto) return null;

  return (
    <div
      role={grave ? "alert" : "status"}
      className={`animate-bi mb-5 flex flex-wrap items-center justify-between gap-3 rounded-3xl px-5 py-3 text-sm ${grave ? "bg-bad-bg text-bad-fg" : "bg-warn-bg text-warn-fg"}`}
    >
      <span>{texto}</span>
      {esDueña && (
        <Link href="/ajustes/suscripcion" className="inline-flex h-9 items-center rounded-full bg-teal px-4 text-sm font-medium text-white no-underline">
          Pagar mensualidad
        </Link>
      )}
    </div>
  );
}
