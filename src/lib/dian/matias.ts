/**
 * Documento equivalente POS electrónico (tipo 20) para MATIAS API.
 * Referencia: https://docs.matias-api.com/docs/billing-fields/
 * Funciones puras: se prueban sin red (supabase/tests no aplica; ver scripts/probar-dian.mjs).
 */
import type { Metodo } from "@/lib/formato";

export type VentaDian = {
  numero: string;
  created_at: string;
  total: number;
  cajero: string;
  sede_direccion: string | null;
  items: { codigo: string; descripcion: string; cantidad: number; total: number }[];
  pagos: { metodo: Metodo; monto: number }[];
  cliente: { nombre: string; documento: string | null; email: string | null; puntos: number } | null;
};
export type ConfigDian = { resolucion_numero: string; prefijo: string | null; terminal: string; iva_pct: number };

// Medios de pago DIAN (lista de códigos UBL 2.1): 10 efectivo, 47 transferencia, 48 tarjeta crédito, 49 tarjeta débito, 1 no definido.
const MEDIO: Record<Metodo, number> = {
  efectivo: 10, tarjeta_debito: 49, tarjeta_credito: 48, nequi: 47, daviplata: 47, bre_b: 47, pse: 47, transferencia: 47,
  addi: 1, sistecredito: 1, otro: 1, puntos: 1,
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const s2 = (n: number) => r2(n).toFixed(2);

/** Fecha y hora de Colombia de un ISO. */
function fechaHora(iso: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(iso));
  const p = (t: string) => f.find((x) => x.type === t)!.value;
  return { date: `${p("year")}-${p("month")}-${p("day")}`, time: `${p("hour")}:${p("minute")}:${p("second")}` };
}

export function construirPOS(v: VentaDian, c: ConfigDian, doc: { id: string; numero: number }, plataforma: string) {
  const pct = c.iva_pct;
  const lines = v.items.map((it) => {
    // Precios con IVA incluido: se separa la base por unidad y se recalcula para que todo cuadre.
    const unidad = r2(it.total / (1 + pct / 100) / it.cantidad);
    const base = r2(unidad * it.cantidad);
    const iva = r2((base * pct) / 100);
    return {
      base, iva,
      json: {
        invoiced_quantity: String(it.cantidad), base_quantity: String(it.cantidad),
        price_amount: s2(unidad), line_extension_amount: s2(base),
        description: it.descripcion.slice(0, 300), code: it.codigo,
        quantity_units_id: 1093, type_item_identifications_id: 4, reference_price_id: 1, free_of_charge_indicator: false,
        tax_totals: [{ tax_id: "1", tax_amount: iva, taxable_amount: base, percent: pct }],
      },
    };
  });
  const base = r2(lines.reduce((a, l) => a + l.base, 0));
  const iva = r2(lines.reduce((a, l) => a + l.iva, 0));
  const conIva = r2(base + iva);
  const redondeo = r2(v.total - conIva);
  const { date, time } = fechaHora(v.created_at);
  const pagos = v.pagos.filter((p) => p.monto > 0);
  const cli = v.cliente?.documento
    ? { company_name: v.cliente.nombre, dni: v.cliente.documento.replace(/\D/g, ""), ...(v.cliente.email ? { email: v.cliente.email } : {}), points: v.cliente.puntos }
    : { company_name: "Consumidor final", dni: "222222222222", points: 0 };

  return {
    resolution_number: c.resolucion_numero,
    ...(c.prefijo ? { prefix: c.prefijo } : {}),
    date, time,
    document_number: doc.numero,
    uuid: doc.id,
    operation_type_id: 1,
    type_document_id: 20,
    currency_id: 272,
    send_email: !!v.cliente?.email,
    notes: `Venta ${v.numero}`,
    point_of_sale: {
      cashier_name: v.cajero, terminal_number: c.terminal, cashier_type: "Caja", sales_code: v.numero,
      address: v.sede_direccion ?? "Sin dirección", sub_total: s2(base),
    },
    software_manufacturer: { owner_name: plataforma, company_name: plataforma, software_name: `${plataforma} POS` },
    customer: cli,
    payments: pagos.map((p) => ({ payment_method_id: 1, means_payment_id: MEDIO[p.metodo] ?? 1, value_paid: s2(p.monto) })),
    lines: lines.map((l) => l.json),
    tax_totals: iva > 0 ? [{ tax_id: "1", tax_amount: iva, taxable_amount: base, percent: pct }] : [],
    legal_monetary_totals: {
      line_extension_amount: s2(base), tax_exclusive_amount: s2(base), tax_inclusive_amount: s2(conIva),
      ...(redondeo !== 0 ? { payable_rounding_amount: s2(redondeo) } : {}),
      payable_amount: s2(v.total),
    },
  };
}

export type Resultado = {
  estado: "aceptado" | "validando" | "rechazado" | "error";
  cufe?: string | null; uuid?: string | null; mensaje: string; qr?: string | null; pdf?: string | null; respuesta?: unknown;
};

type RespuestaMatias = {
  uuid?: string; message?: string; success?: boolean; XmlDocumentKey?: string; ZipKey?: string; errors?: Record<string, string[]>;
  code?: string; reference?: string;
  response?: { IsValid?: string; StatusCode?: string; StatusDescription?: string; StatusMessage?: string; ErrorMessage?: unknown; ErrorMessageList?: unknown };
  qr?: { url?: string } | null; pdf?: { url?: string } | null;
};

const textoErrores = (x: unknown): string => {
  if (!x) return "";
  if (typeof x === "string") return x;
  if (Array.isArray(x)) return x.map(textoErrores).filter(Boolean).join(" · ");
  if (typeof x === "object") return Object.values(x as Record<string, unknown>).map(textoErrores).filter(Boolean).join(" · ");
  return String(x);
};

/** Interpreta la respuesta de MATIAS (producción, habilitación y errores). */
export function interpretar(status: number, j: RespuestaMatias): Resultado {
  const base = { cufe: j.XmlDocumentKey ?? null, uuid: j.uuid ?? null, respuesta: j };
  if (status === 422) return { ...base, estado: "rechazado", mensaje: `Datos no válidos: ${textoErrores(j.errors) || j.message}` };
  if (status === 409 && /IN_(TRANSMISSION|VALIDATION)/.test(j.code ?? "")) return { ...base, estado: "validando", mensaje: "La DIAN está validando el documento." };
  if (status === 409) return { ...base, estado: "rechazado", mensaje: j.message ?? "Número ya usado con otro contenido." };
  if (status === 500 && j.code === "DOCUMENT_POSSIBLY_SENT") return { ...base, estado: "validando", mensaje: "Posiblemente enviado; se confirmará el estado." };
  if (status === 401 || status === 403) return { ...base, estado: "error", mensaje: "La llave de MATIAS no es válida o venció." };
  if (status >= 500 || status === 0) return { ...base, estado: "error", mensaje: j.message ?? "El proveedor o la DIAN no respondieron. Se puede reintentar." };
  const r = j.response ?? {};
  if (r.IsValid === "true" || r.StatusCode === "00") {
    return { ...base, estado: "aceptado", mensaje: r.StatusDescription ?? "Documento validado por la DIAN.", qr: j.qr?.url ?? null, pdf: j.pdf?.url ?? null };
  }
  if (r.IsValid === "false") return { ...base, estado: "rechazado", mensaje: textoErrores(r.ErrorMessage) || r.StatusDescription || "Rechazado por la DIAN." };
  // Habilitación (set de pruebas): la DIAN responde con ZipKey y valida después
  const lista = textoErrores(r.ErrorMessageList);
  if (lista) return { ...base, estado: "rechazado", mensaje: lista };
  if (j.ZipKey) return { ...base, estado: "validando", mensaje: "Enviado al set de pruebas de la DIAN." };
  return { ...base, estado: "error", mensaje: j.message ?? `Respuesta inesperada (${status}).` };
}

export async function enviarMatias(url: string, token: string, cuerpo: unknown): Promise<Resultado> {
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/invoice`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(45000),
    });
    const j = (await res.json().catch(() => ({}))) as RespuestaMatias;
    return interpretar(res.status, j);
  } catch (e) {
    return { estado: "error", mensaje: `No se pudo conectar con MATIAS: ${(e as Error).message}` };
  }
}
