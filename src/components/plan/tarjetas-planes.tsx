import Link from "next/link";
import { formatoCOP, formatoFecha } from "@/components/ui";
import { mesesGratis, type OpcionPlan, type Plan } from "@/lib/planes";

const CHECK = "M5 12.5l4.2 4.2L19 7";
const NO = "M6 6l12 12M18 6L6 18";

function Linea({ si = true, inv = false, children }: { si?: boolean; inv?: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-start gap-2.5 text-sm ${si ? "" : inv ? "text-inv-muted line-through decoration-1" : "text-muted line-through decoration-1"}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`mt-0.5 flex-none ${!si ? "text-muted" : inv ? "text-inv-muted" : "text-teal-ink"}`}>
        <path d={si ? CHECK : NO} />
      </svg>
      <span>{children}</span>
    </li>
  );
}

/** Tarjetas de los planes con el precio, lo que incluye y el botón para cambiar. */
export function TarjetasPlanes({ planes, opciones, esDueña, planSiguiente, pagadoHasta }: {
  planes: Plan[]; opciones: OpcionPlan[]; esDueña: boolean; planSiguiente: string | null; pagadoHasta: string;
}) {
  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(250px,1fr))]">
      {planes.map((p, i) => {
        const op = opciones.find((o) => o.plan_id === p.id);
        const actual = op?.tipo === "actual";
        const programado = planSiguiente === p.id;
        const gratis = mesesGratis(p);
        return (
          <article
            key={p.id}
            className={`animate-bi relative flex flex-col gap-4 rounded-3xl p-5 ${actual ? "inv" : "border border-borde bg-card shadow-suave"}`}
            style={{ animationDelay: `${0.08 * i + 0.1}s` }}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-lg font-medium">{p.nombre}</span>
              {actual ? (
                <span className="inline-flex h-6 items-center rounded-full bg-white/15 px-2.5 text-xs font-medium dark:bg-black/10">Tu plan</span>
              ) : programado ? (
                <span className="inline-flex h-6 items-center rounded-full bg-chip px-2.5 text-xs font-medium">Programado</span>
              ) : p.destacado ? (
                <span className="inline-flex h-6 items-center rounded-full bg-teal-soft px-2.5 text-xs font-medium text-teal-ink">Más elegido</span>
              ) : null}
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[30px] font-light leading-none tracking-[-0.02em]">
                {formatoCOP(p.precio_mensual)}
                <span className={`text-sm ${actual ? "text-inv-muted" : "text-muted"}`}> / mes</span>
              </span>
              {p.precio_anual ? (
                <span className={`text-xs ${actual ? "text-inv-muted" : "text-muted"}`}>
                  o {formatoCOP(p.precio_anual)} al año{gratis > 0 ? ` · ${gratis} ${gratis === 1 ? "mes gratis" : "meses gratis"}` : ""}
                </span>
              ) : null}
              {actual && op && op.precio_actual !== p.precio_mensual && (
                <span className="text-xs text-inv-muted">Tu precio especial: {formatoCOP(op.precio_actual)} / mes</span>
              )}
            </div>
            {p.descripcion && <p className={`m-0 text-sm ${actual ? "text-inv-muted" : "text-muted"}`}>{p.descripcion}</p>}
            <ul className="m-0 flex flex-1 list-none flex-col gap-2 p-0">
              <Linea inv={actual}>{p.max_sedes === 1 ? "1 sede" : `Hasta ${p.max_sedes} sedes`}</Linea>
              <Linea inv={actual}>Hasta {p.max_usuarios} usuarios</Linea>
              <Linea inv={actual} si={p.tienda_en_linea}>Tienda en línea</Linea>
              {p.caracteristicas.map((c) => <Linea inv={actual} key={c}>{c}</Linea>)}
            </ul>

            <div className="flex flex-col gap-1.5">
              {actual ? (
                <span className="inline-flex h-[42px] items-center justify-center rounded-full border border-white/25 text-sm dark:border-black/15">Plan actual</span>
              ) : programado ? (
                <span className="text-center text-sm text-muted">Empieza el {formatoFecha(op?.efectivo_desde ?? pagadoHasta)}</span>
              ) : op?.motivo ? (
                <span className="rounded-2xl bg-chip px-3 py-2 text-center text-xs text-muted">{op.motivo}</span>
              ) : esDueña && op ? (
                <>
                  <Link
                    href={`/ajustes/suscripcion/plan/${p.id}`}
                    className={`inline-flex h-[42px] items-center justify-center rounded-full px-[18px] text-sm font-medium no-underline ${op.tipo === "subida" ? "bg-teal text-white" : "border border-ghost-border bg-ghost text-text hover:bg-chip"}`}
                  >
                    {op.tipo === "subida" ? `Subir a ${p.nombre}` : `Cambiar a ${p.nombre}`}
                  </Link>
                  <span className="text-center text-xs text-muted">
                    {op.tipo === "subida"
                      ? op.monto > 0 ? `Hoy pagas ${formatoCOP(op.monto)} por ${op.dias_restantes} días` : "Sin cobro hoy"
                      : op.inmediato ? "El cambio es inmediato" : `Empieza el ${formatoFecha(op.efectivo_desde)}, sin cobros extra`}
                  </span>
                </>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
