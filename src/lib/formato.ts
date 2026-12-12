export const MATERIALES = { oro: "Oro", plata: "Plata", esmeralda: "Esmeraldas", laminado: "Oro laminado", otro: "Otro" } as const;
export type Material = keyof typeof MATERIALES;

export const METODOS = {
  efectivo: "Efectivo",
  tarjeta_debito: "Tarjeta débito",
  tarjeta_credito: "Tarjeta crédito",
  nequi: "Nequi",
  daviplata: "Daviplata",
  bre_b: "Bre-B",
  pse: "PSE",
  transferencia: "Transferencia",
  addi: "Addi",
  sistecredito: "Sistecrédito",
  otro: "Otro",
  puntos: "Puntos de fidelización",
} as const;
export type Metodo = keyof typeof METODOS;

export const ESTADO_VENTA: Record<string, { texto: string; tono: "ok" | "warn" | "bad" | "neutro" }> = {
  pagada: { texto: "Pagada", tono: "ok" },
  separe_activo: { texto: "Separe activo", tono: "warn" },
  separe_completado: { texto: "Pagado, por entregar", tono: "ok" },
  separe_cancelado: { texto: "Separe cancelado", tono: "neutro" },
  anulada: { texto: "Anulada", tono: "bad" },
};

export const hoyBogota = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());

export const horaCorta = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });

/** Enlace de WhatsApp con mensaje prellenado (número colombiano por defecto). */
export function enlaceWhatsApp(telefono: string | null | undefined, mensaje: string) {
  const d = (telefono ?? "").replace(/\D/g, "");
  const n = d.length === 10 ? "57" + d : d;
  return `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}`;
}

/** Fecha (AAAA-MM-DD) dentro de n días, hora de Colombia. */
export const fechaEnDias = (dias: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(Date.now() + dias * 864e5));

/** 450 → "7 h 30" */
export const horas = (min: number) => {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
};
export const horasDecimal = (min: number) => (min / 60).toFixed(2).replace(".", ",");

/** Lunes (AAAA-MM-DD) de la semana de una fecha. */
export function lunesDe(fecha: string) {
  const d = new Date(fecha + "T12:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
export function sumarDias(fecha: string, n: number) {
  const d = new Date(fecha + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Fecha local de Colombia de un timestamp ISO. */
export const fechaLocal = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(iso));
export const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

// ---------- Fidelización ----------
export type Nivel = { id: "plata" | "oro" | "esmeralda"; nombre: string; tono: "neutro" | "warn" | "ok" };
export const NIVELES: Record<Nivel["id"], Nivel> = {
  plata: { id: "plata", nombre: "Plata", tono: "neutro" },
  oro: { id: "oro", nombre: "Oro", tono: "warn" },
  esmeralda: { id: "esmeralda", nombre: "Esmeralda", tono: "ok" },
};
/** Nivel según lo comprado en los últimos 12 meses. */
export const nivelCliente = (total12m: number, oro: number, esmeralda: number): Nivel =>
  total12m >= esmeralda ? NIVELES.esmeralda : total12m >= oro ? NIVELES.oro : NIVELES.plata;

// ---------- Taller ----------
export const TIPOS_TALLER = {
  reparacion: "Reparación",
  talla: "Ajuste de talla",
  grabado: "Grabado",
  limpieza: "Limpieza y brillo",
  encargo: "Encargo / fabricación",
  garantia: "Garantía",
  otro: "Otro",
} as const;
export type TipoTaller = keyof typeof TIPOS_TALLER;

export const ESTADO_TALLER: Record<string, { texto: string; tono: "ok" | "warn" | "bad" | "neutro" }> = {
  recibida: { texto: "Recibida", tono: "neutro" },
  en_proceso: { texto: "En el taller", tono: "warn" },
  lista: { texto: "Lista para entregar", tono: "ok" },
  entregada: { texto: "Entregada", tono: "neutro" },
  cancelada: { texto: "Cancelada", tono: "bad" },
};
