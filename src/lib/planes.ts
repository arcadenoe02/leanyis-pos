/** Opción de cambio de plan, tal como la cotiza la base de datos (opciones_de_plan). */
export type OpcionPlan = {
  plan_id: string;
  tipo: "actual" | "subida" | "bajada";
  precio_actual: number;
  precio_nuevo: number;
  dias_restantes: number;
  monto: number;
  inmediato: boolean;
  efectivo_desde: string;
  motivo: string | null;
};

export type Plan = {
  id: string;
  nombre: string;
  precio_mensual: number;
  precio_anual: number | null;
  max_sedes: number;
  max_usuarios: number;
  tienda_en_linea: boolean;
  descripcion: string | null;
  caracteristicas: string[];
  destacado: boolean;
  orden: number;
};

export const CAMPOS_PLAN = "id, nombre, precio_mensual, precio_anual, max_sedes, max_usuarios, tienda_en_linea, descripcion, caracteristicas, destacado, orden";

/** Meses de regalo al pagar el año. */
export const mesesGratis = (p: Pick<Plan, "precio_mensual" | "precio_anual">) =>
  p.precio_anual && p.precio_mensual ? Math.round((p.precio_mensual * 12 - p.precio_anual) / p.precio_mensual) : 0;
