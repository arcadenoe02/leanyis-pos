import type { Tono } from "@/components/ui";
import type { EstadoSuscripcion } from "@/lib/permisos";

export const ESTADO_TEXTO: Record<EstadoSuscripcion, { texto: string; tono: Tono }> = {
  activa: { texto: "Al día", tono: "ok" },
  por_vencer: { texto: "Por vencer", tono: "warn" },
  gracia: { texto: "En gracia", tono: "warn" },
  solo_lectura: { texto: "Solo lectura", tono: "bad" },
  suspendida: { texto: "Suspendida", tono: "bad" },
};
