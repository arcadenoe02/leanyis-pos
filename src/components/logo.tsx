import { NOMBRE_PLATAFORMA } from "@/lib/marca";

export type MarcaEmpresa = { nombre: string; slug: string } | null | undefined;

/** Monograma de Leanyis (L en esmeralda talla esmeralda), diseñado para ese cliente. */
export function MonogramaLeanyis({ size = 42 }: { size?: number }) {
  return (
    <span role="img" aria-label="Leanyis Jewelry" className="anillo-oro flex flex-none items-center justify-center rounded-full bg-av" style={{ width: size, height: size }}>
      <svg width={size * 0.72} height={size * 0.72} viewBox="40 6 120 188" fill="none" aria-hidden="true">
        <g stroke="var(--av-text)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M94 42 C88 26 76 16 60 12" strokeWidth="7" />
          <path d="M106 42 C112 26 124 16 140 12" strokeWidth="7" />
          <path d="M70 42 L130 42 L150 62 L150 168 L130 188 L70 188 L50 168 L50 62 Z" strokeWidth="7" />
          <path d="M88 92 L88 150 L122 150" strokeWidth="11" />
        </g>
        <path d="M83 64 L93 64 L97 68 L97 82 L93 86 L83 86 L79 82 L79 68 Z" fill="var(--teal)" />
      </svg>
    </span>
  );
}

function LogotipoLeanyis({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-flex items-end text-2xl font-light leading-none tracking-[-0.01em] ${className}`}>
      leany
      <span className="relative inline-block">
        ı
        <svg width="6" height="8" viewBox="0 0 20 24" className="absolute -left-px top-[0.02em]">
          <path d="M5 1 L15 1 L19 5 L19 19 L15 23 L5 23 L1 19 L1 5 Z" fill="var(--teal)" />
        </svg>
      </span>
      s
    </span>
  );
}

/** Monograma genérico: inicial de la joyería dentro de una talla esmeralda. */
function MonogramaInicial({ nombre, size = 42 }: { nombre: string; size?: number }) {
  return (
    <span role="img" aria-label={nombre} className="anillo-oro flex flex-none items-center justify-center rounded-full bg-av" style={{ width: size, height: size }}>
      <svg width={size * 0.72} height={size * 0.72} viewBox="0 0 100 100" fill="none" aria-hidden="true">
        <path d="M30 8 L70 8 L88 26 L88 74 L70 92 L30 92 L12 74 L12 26 Z" stroke="var(--av-text)" strokeWidth="5" strokeLinejoin="round" />
        <text x="50" y="66" textAnchor="middle" fontSize="44" fontWeight="300" fill="var(--av-text)" fontFamily="var(--font-outfit), sans-serif">
          {nombre.trim().charAt(0).toUpperCase()}
        </text>
      </svg>
    </span>
  );
}

/** Marca de la plataforma: gema facetada neutra. */
function MonogramaPlataforma({ size = 42 }: { size?: number }) {
  return (
    <span role="img" aria-label={NOMBRE_PLATAFORMA} className="anillo-oro flex flex-none items-center justify-center rounded-full bg-av" style={{ width: size, height: size }}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 100 100" fill="none" aria-hidden="true">
        <g stroke="var(--av-text)" strokeWidth="5" strokeLinejoin="round">
          <path d="M22 14 L78 14 L94 38 L50 90 L6 38 Z" />
          <path d="M6 38 L94 38 M36 14 L28 38 L50 90 L72 38 L64 14" />
        </g>
        <path d="M36 14 L64 14 L72 38 L28 38 Z" fill="var(--teal)" />
      </svg>
    </span>
  );
}

/** Marca de la cabecera: la de la joyería dentro del POS, la de la plataforma fuera de él. */
export function Marca({ empresa }: { empresa?: MarcaEmpresa }) {
  if (empresa?.slug === "leanyis") {
    return <div className="flex items-center gap-2.5"><MonogramaLeanyis /><LogotipoLeanyis className="max-sm:hidden" /></div>;
  }
  const nombre = empresa?.nombre ?? NOMBRE_PLATAFORMA;
  return (
    <div className="flex items-center gap-2.5">
      {empresa ? <MonogramaInicial nombre={nombre} /> : <MonogramaPlataforma />}
      <span className={`max-w-[180px] truncate text-2xl font-light leading-none tracking-[-0.01em] max-sm:hidden ${empresa ? "lowercase" : ""}`}>{nombre}</span>
    </div>
  );
}

/** Monograma (solo el ícono) de una joyería, o el de la plataforma. */
export function MonogramaEmpresa({ empresa, size = 42 }: { empresa?: MarcaEmpresa; size?: number }) {
  if (empresa?.slug === "leanyis") return <MonogramaLeanyis size={size} />;
  return empresa ? <MonogramaInicial nombre={empresa.nombre} size={size} /> : <MonogramaPlataforma size={size} />;
}
