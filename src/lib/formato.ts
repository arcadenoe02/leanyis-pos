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
