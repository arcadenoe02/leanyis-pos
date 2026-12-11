import { entrarDemo } from "@/lib/acciones/demo";
import { NOMBRE_ROL, type Rol } from "@/lib/permisos";

const ROLES: { rol: Rol; corto: string }[] = [
  { rol: "superadmin", corto: "SA" },
  { rol: "admin", corto: "AD" },
  { rol: "asesor", corto: "AS" },
  { rol: "contador", corto: "CO" },
];

/** Menú flotante a la derecha, solo para el dueño de la plataforma: ver la demo como cada rol. */
export function MenuVista({ rolActual }: { rolActual: Rol }) {
  return (
    <nav aria-label="Ver como" className="vidrio fixed right-3 top-1/2 z-[40] flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-borde bg-header p-1.5 shadow-suave max-sm:bottom-[104px] max-sm:top-auto max-sm:translate-y-0">
      <span className="px-1 pt-1 text-[10px] uppercase tracking-wider text-muted">Ver como</span>
      {ROLES.map(({ rol, corto }) => (
        <form key={rol} action={entrarDemo.bind(null, rol)}>
          <button
            type="submit"
            title={`Ver como ${NOMBRE_ROL[rol]} (empresa demo)`}
            aria-label={`Ver como ${NOMBRE_ROL[rol]}`}
            aria-current={rol === rolActual ? "true" : undefined}
            className={`flex size-10 items-center justify-center rounded-full border-0 text-[12px] font-medium ${rol === rolActual ? "bg-teal text-white" : "bg-icon-btn text-text"}`}
          >
            {corto}
          </button>
        </form>
      ))}
      <a href="/plataforma" title="Volver al panel de la plataforma" aria-label="Panel de la plataforma" className="flex size-10 items-center justify-center rounded-full bg-av text-av-text no-underline">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" /></svg>
      </a>
    </nav>
  );
}
