import { FormAccion } from "@/components/form-accion";
import { Campo, Selector } from "@/components/ui";
import { CalculadoraPrecio } from "@/components/inventario/calculadora-precio";
import { guardarProducto } from "@/lib/acciones/inventario";
import { MATERIALES } from "@/lib/formato";

export type ProductoForm = {
  id: string; codigo: string; nombre: string; descripcion: string | null; material: string; tipo: string | null; kilataje: string | null;
  peso_gramos: number | null; piedra: string | null; quilates: number | null; certificado: string | null; garantia_meses: number;
  costo: number | null; precio: number; stock_minimo: number; publicado_tienda: boolean;
};

const TIPOS = ["Anillo", "Argolla", "Cadena", "Dije", "Aretes", "Topos", "Pulsera", "Collar", "Tobillera", "Esmeralda suelta", "Reloj", "Otro"];

export function FormProducto({ p, sedes, metales, deshabilitado }: {
  p?: ProductoForm; sedes: { id: string; nombre: string }[]; metales: { clave: string; nombre: string; precio_gramo: number }[]; deshabilitado?: boolean;
}) {
  return (
    <FormAccion accion={guardarProducto} boton={p ? "Guardar cambios" : "Crear pieza"} deshabilitado={deshabilitado}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
        <Campo etiqueta="Nombre" name="nombre" required defaultValue={p?.nombre} placeholder="Solitario esmeralda" className="col-span-full sm:col-span-2" />
        <Campo etiqueta="Código (vacío = automático)" name="codigo" defaultValue={p?.codigo} placeholder="LJ-AN-0001" />
        <Selector etiqueta="Material" name="material" defaultValue={p?.material ?? "oro"}>
          {Object.entries(MATERIALES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </Selector>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-muted">Tipo</span>
          <input name="tipo" list="tipos" defaultValue={p?.tipo ?? ""} className="h-11 rounded-full border border-borde bg-input px-4 text-sm text-text outline-none focus:border-teal" />
          <datalist id="tipos">{TIPOS.map((t) => <option key={t} value={t} />)}</datalist>
        </label>
        <Campo etiqueta="Kilataje / ley" name="kilataje" defaultValue={p?.kilataje ?? ""} placeholder="18k, 925" />
        <Campo etiqueta="Peso (g)" name="peso_gramos" id="peso_gramos" type="number" step="0.01" min="0" defaultValue={p?.peso_gramos ?? ""} />
        <Campo etiqueta="Piedra" name="piedra" defaultValue={p?.piedra ?? ""} placeholder="Esmeralda Muzo" />
        <Campo etiqueta="Quilates" name="quilates" type="number" step="0.01" min="0" defaultValue={p?.quilates ?? ""} />
        <Campo etiqueta="Certificado gemológico" name="certificado" defaultValue={p?.certificado ?? ""} />
        <Campo etiqueta="Garantía (meses)" name="garantia_meses" type="number" min="0" defaultValue={p?.garantia_meses ?? 0} />
      </div>
      <CalculadoraPrecio metales={metales} />
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
        <Campo etiqueta="Precio de venta (IVA incluido)" name="precio" id="precio" type="number" min="0" required defaultValue={p?.precio ?? ""} />
        <Campo etiqueta="Costo (privado)" name="costo" type="number" min="0" defaultValue={p?.costo ?? ""} />
        <Campo etiqueta="Avisar stock bajo desde" name="stock_minimo" type="number" min="0" defaultValue={p?.stock_minimo ?? 1} />
        {!p && (
          <>
            <Campo etiqueta="Unidades iniciales" name="stock_inicial" type="number" min="0" defaultValue="1" />
            <Selector etiqueta="En la sede" name="sede_inicial" defaultValue={sedes[0]?.id}>
              {sedes.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </Selector>
          </>
        )}
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-muted">Descripción (sale en la tienda en línea)</span>
        <textarea name="descripcion" rows={2} defaultValue={p?.descripcion ?? ""} className="rounded-2xl border border-borde bg-input px-4 py-3 text-sm text-text outline-none focus:border-teal" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="publicado_tienda" defaultChecked={p?.publicado_tienda} className="size-4 accent-[var(--teal)]" />
        Mostrar en la tienda en línea (fase 5)
      </label>
    </FormAccion>
  );
}
