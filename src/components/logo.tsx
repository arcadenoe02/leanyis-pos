/** Monograma (B: L en esmeralda talla esmeralda) + logotipo en minúscula con punto esmeralda (C). */
export function Monograma({ size = 42 }: { size?: number }) {
  return (
    <span
      role="img"
      aria-label="Leanyis Jewelry"
      className="flex flex-none items-center justify-center rounded-full bg-av"
      style={{ width: size, height: size }}
    >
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

export function Logotipo({ className = "" }: { className?: string }) {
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

export function Marca() {
  return (
    <div className="flex items-center gap-2.5">
      <Monograma />
      <Logotipo className="max-sm:hidden" />
    </div>
  );
}
