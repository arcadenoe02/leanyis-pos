/** Esqueleto que aparece al instante mientras carga cualquier sección. */
export default function Cargando() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Cargando">
      <div className="esqueleto h-5 w-64 max-w-full" />
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-3xl border border-borde bg-card p-5">
            <div className="esqueleto h-4 w-28" />
            <div className="esqueleto h-3 w-40" />
            <div className="esqueleto mt-4 h-9 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-3xl border border-borde bg-card p-5">
            <div className="esqueleto h-4 w-36" />
            {[0, 1, 2, 3].map((j) => <div key={j} className="esqueleto h-10 w-full" />)}
          </div>
        ))}
      </div>
    </div>
  );
}
