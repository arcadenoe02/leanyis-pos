/** Foto de la pieza o, si no tiene, una gema facetada elegante. */
export function FotoPieza({ src, alt, className = "" }: { src: string | null | undefined; alt: string; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} loading="lazy" className={`size-full object-cover ${className}`} />;
  }
  return (
    <span role="img" aria-label={alt} className={`flex size-full items-center justify-center bg-[radial-gradient(circle_at_30%_25%,var(--chip),var(--card))] ${className}`}>
      <svg width="38%" viewBox="0 0 100 100" fill="none" aria-hidden="true">
        <g stroke="var(--teal-ink)" strokeWidth="2.2" strokeLinejoin="round" opacity="0.8">
          <path d="M22 14 L78 14 L94 38 L50 90 L6 38 Z" />
          <path d="M6 38 L94 38 M36 14 L28 38 L50 90 L72 38 L64 14" />
        </g>
        <path d="M36 14 L64 14 L72 38 L28 38 Z" fill="var(--teal)" opacity="0.85" />
      </svg>
    </span>
  );
}
