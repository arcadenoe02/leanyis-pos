"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore, type CSSProperties } from "react";
import type { Suscripcion } from "@/lib/sesion";
import { formatoCOP, formatoFecha } from "@/components/ui";
import css from "./barra.module.css";

const DIAS_AVISO = 5; // igual que suscripciones.dias_aviso por defecto
const DIAS_CICLO = 30;

/** Suma días a una fecha ISO (AAAA-MM-DD) sin depender de la hora actual. */
function sumarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
function diferencia(a: string, b: string) {
  return Math.round((new Date(`${a}T12:00:00Z`).getTime() - new Date(`${b}T12:00:00Z`).getTime()) / 86_400_000);
}
const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? "" : "s"}`;

type Tono = "oro" | "naranja" | "rojo";

/* ---- celebración: si la fecha pagada avanzó desde la última visita ---- */
const CLAVE = "plan:pagado_hasta";
let celebrarCache: string | null = null;
function leerCelebracion(actual: string) {
  if (celebrarCache !== null) return celebrarCache === "si";
  let previo: string | null = null;
  try { previo = localStorage.getItem(CLAVE); } catch {}
  celebrarCache = previo && previo < actual ? "si" : "no";
  return celebrarCache === "si";
}
const nada = () => () => {};

export function BarraPlan({ s, esDueña }: { s: Suscripcion; esDueña: boolean }) {
  const sinVencimiento = s.es_demo || s.dias_restantes > 365;
  const tono: Tono =
    s.estado === "activa" ? "oro" : s.estado === "por_vencer" ? "naranja" : "rojo";

  const celebrar = useSyncExternalStore(nada, () => leerCelebracion(s.pagado_hasta), () => false);
  useEffect(() => {
    try { localStorage.setItem(CLAVE, s.pagado_hasta); } catch {}
  }, [s.pagado_hasta]);

  const diasGracia = Math.max(0, diferencia(s.fin_gracia, s.pagado_hasta));
  const avisoDesde = sumarDias(s.pagado_hasta, -DIAS_AVISO);
  const lecturaDesde = sumarDias(s.fin_gracia, 1);
  const vencidoHace = -s.dias_restantes;

  // Texto principal según el estado
  let titulo: string;
  let detalle: string;
  if (s.estado === "suspendida") {
    titulo = "Cuenta suspendida";
    detalle = "Comunícate con M-Ideas";
  } else if (sinVencimiento) {
    titulo = "Al día";
    detalle = s.es_demo ? "Cuenta demo sin vencimiento" : "Pagada por adelantado";
  } else if (s.estado === "activa") {
    titulo = `Pagado hasta ${formatoFecha(s.pagado_hasta)}`;
    detalle = `Quedan ${plural(s.dias_restantes, "día")}`;
  } else if (s.estado === "por_vencer") {
    titulo = s.dias_restantes === 0 ? "Vence hoy" : `Vence en ${plural(s.dias_restantes, "día")}`;
    detalle = formatoFecha(s.pagado_hasta);
  } else if (s.estado === "gracia") {
    titulo = `Vencida hace ${plural(vencidoHace, "día")}`;
    const quedan = diasGracia - vencidoHace;
    detalle = quedan <= 0 ? "Último día de gracia" : `${plural(quedan, "día")} de gracia`;
  } else {
    titulo = "Mensualidad vencida";
    detalle = "Modo solo lectura";
  }

  // Avance: en el mes pagado, lo que queda; vencida, lo que se consumió de la gracia
  const avance = sinVencimiento
    ? 1
    : s.dias_restantes >= 0
      ? Math.min(1, s.dias_restantes / DIAS_CICLO)
      : Math.min(1, vencidoHace / Math.max(1, diasGracia));

  // Etapas de la cuenta
  const etapas = [
    { clave: "activa", t: "Al día", d: "Todo funciona con normalidad.", f: sinVencimiento ? "" : `hasta ${formatoFecha(sumarDias(avisoDesde, -1))}` },
    { clave: "por_vencer", t: "Aviso de vencimiento", d: `${DIAS_AVISO} días antes. Todo sigue funcionando.`, f: sinVencimiento ? "" : formatoFecha(avisoDesde) },
    { clave: "gracia", t: "Periodo de gracia", d: `${plural(diasGracia, "día")} después del vencimiento.`, f: sinVencimiento ? "" : formatoFecha(sumarDias(s.pagado_hasta, 1)) },
    { clave: "solo_lectura", t: "Solo lectura", d: "Se consulta y exporta; no se registran ventas.", f: sinVencimiento ? "" : formatoFecha(lecturaDesde) },
  ];
  const actual = s.estado === "suspendida" ? 3 : etapas.findIndex((e) => e.clave === s.estado);
  const colorTono = tono === "oro" ? "#c9a227" : tono === "naranja" ? "#f08a1c" : "#d63a40";

  const mensaje =
    s.estado === "activa"
      ? "Tu cuenta está al día. Gracias por tu pago."
      : s.estado === "por_vencer"
        ? "Paga antes del vencimiento para no ver avisos."
        : s.estado === "gracia"
          ? `Todo sigue funcionando hasta el ${formatoFecha(s.fin_gracia)}.`
          : "Al pagar, el sistema se reactiva al instante y no se pierde información.";

  const chispas = Array.from({ length: 14 }, (_, i) => {
    const ang = (i / 14) * Math.PI * 2;
    return {
      left: `${8 + ((i * 37) % 84)}%`,
      "--dx": `${Math.round(Math.cos(ang) * 60)}px`,
      "--dy": `${Math.round(Math.sin(ang) * 26)}px`,
      animationDelay: `${(i % 5) * 0.08}s`,
    } as CSSProperties;
  });

  return (
    <div className={`${css.envoltura} animate-bi`}>
      <div
        className={`${css.barra} ${css[tono]}`}
        tabIndex={0}
        role={tono === "rojo" ? "alert" : "status"}
        aria-label={`Mensualidad: ${titulo}. ${detalle}.`}
      >
        <span className={css.gema} aria-hidden />
        <span className={css.plan}>
          <b>Plan {s.plan_nombre}</b>
          <span>{formatoCOP(s.precio_mensual)} al mes</span>
        </span>
        <span className={css.pista} aria-hidden>
          <span className={css.relleno} style={{ width: `${avance * 100}%` }} />
          <span className={css.hoy} style={{ left: `${avance * 100}%` }} />
        </span>
        <span className={css.plazo}>
          <b>{titulo}</b>
          <span>{detalle}</span>
        </span>
        {esDueña && tono !== "oro" ? (
          <Link href="/ajustes/suscripcion" className={`${css.accion} bg-teal text-white`}>
            Pagar ahora
          </Link>
        ) : (
          <Link href="/ajustes/suscripcion" className={`${css.accion} ${css.accionSuave}`}>
            Ver detalle
          </Link>
        )}
        {celebrar && (
          <span className={css.fiesta} aria-hidden>
            {chispas.map((st, i) => <span key={i} className={css.chispa} style={st} />)}
            <span className={css.gracias}>¡Pago recibido! Tu cuenta está al día</span>
          </span>
        )}
      </div>

      <div className={css.tarjeta} role="tooltip">
        <div className="flex items-start justify-between gap-3">
          <span className="flex flex-col">
            <span className="text-xs uppercase tracking-[0.08em] text-muted">Estado de la cuenta</span>
            <span className="text-base font-medium">Plan {s.plan_nombre}</span>
          </span>
          <span
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={{ background: `color-mix(in srgb, ${colorTono} 18%, transparent)`, color: tono === "oro" ? "inherit" : colorTono }}
          >
            {s.estado === "activa" ? "Al día" : s.estado === "por_vencer" ? "Por vencer" : s.estado === "gracia" ? "En gracia" : s.estado === "suspendida" ? "Suspendida" : "Solo lectura"}
          </span>
        </div>
        <dl className="m-0 mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
          <dt className="text-muted">Valor mensual</dt>
          <dd className="m-0 text-right font-medium">{formatoCOP(s.precio_mensual)}</dd>
          <dt className="text-muted">Pagado hasta</dt>
          <dd className="m-0 text-right font-medium">{sinVencimiento ? "Sin vencimiento" : formatoFecha(s.pagado_hasta)}</dd>
          {!sinVencimiento && (
            <>
              <dt className="text-muted">{s.dias_restantes >= 0 ? "Días restantes" : "Días vencida"}</dt>
              <dd className="m-0 text-right font-medium">{Math.abs(s.dias_restantes)}</dd>
            </>
          )}
        </dl>
        <ol className={css.etapas} style={{ "--tono": colorTono } as CSSProperties}>
          {etapas.map((e, i) => (
            <li key={e.clave} className={`${css.etapa} ${i < actual ? css.etapaPasada : ""} ${i === actual ? css.etapaActual : ""}`}>
              <span className={css.punto} />
              <span>
                {e.t}
                {i === actual && <small>{e.d}</small>}
              </span>
              <span className={css.fecha}>{e.f}</span>
            </li>
          ))}
        </ol>
        {s.plan_siguiente_nombre && (
          <p className="m-0 mt-3 text-[12.5px]">Desde tu próxima renovación pasas al plan <strong className="font-medium">{s.plan_siguiente_nombre}</strong>.</p>
        )}
        <p className="m-0 mt-3 rounded-2xl bg-chip px-3 py-2 text-[12.5px] text-muted">{mensaje}</p>
      </div>
    </div>
  );
}
