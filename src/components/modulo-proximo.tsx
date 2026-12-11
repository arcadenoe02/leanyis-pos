import { moduloPorId } from "@/lib/permisos";
import { Icono, Intro, Tarjeta } from "@/components/ui";

const FASES: Record<number, string> = {
  2: "Fase 2 · Vender e inventario",
  3: "Fase 3 · Equipo y turnos",
  4: "Fase 4 · Facturación DIAN, clientes y taller",
  5: "Fase 5 · Tienda en línea",
};

/** Marcador para los módulos que llegan en fases siguientes. */
export function ModuloProximo({ id }: { id: string }) {
  const m = moduloPorId(id)!;
  return (
    <div className="flex flex-col gap-5">
      <Intro>{m.descripcion}</Intro>
      <Tarjeta className="items-center py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-chip text-teal-ink">
          <Icono d={m.icono} size={24} />
        </span>
        <span className="text-lg font-medium">En construcción</span>
        <span className="max-w-md text-sm text-muted">Este módulo llega en la {FASES[m.fase] ?? `fase ${m.fase}`}. Los permisos por rol ya están listos.</span>
      </Tarjeta>
    </div>
  );
}
