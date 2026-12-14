import type { CSSProperties, ReactNode } from "react";
import { MonogramaEmpresa } from "@/components/logo";
import css from "./carne.module.css";

export const CARGO: Record<string, string> = { superadmin: "Superadministrador(a)", admin: "Administrador(a)", asesor: "Asesor(a) de venta", contador: "Contador(a)" };

/** Silueta para el carné sin foto. */
function Silueta() {
  return (
    <svg width="76" height="88" viewBox="0 0 76 88" aria-hidden>
      <circle cx="38" cy="32" r="17" fill="currentColor" opacity="0.55" />
      <path d="M4 88c2-20 16-32 34-32s32 12 34 32z" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

const numeroDe = (texto: string) => {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return String(h % 1_000_000).padStart(6, "0");
};

export type DatosCarne = {
  nombre: string;
  cargo: string;
  sede?: string | null;
  foto?: string | null;
  empresa?: { nombre: string; slug: string } | null;
};

/** Carné de ingreso con cinta, foto, nombre, cargo y holograma. */
export function Carne({ datos, chico, grande, retraso = 0, children }: { datos: DatosCarne; chico?: boolean; grande?: boolean; retraso?: number; children?: ReactNode }) {
  return (
    <span className={`${css.colgante} ${css.entrada}`} style={{ animationDelay: `${retraso}s` } as CSSProperties}>
      <span className={css.cinta} aria-hidden />
      <span className={css.gancho} aria-hidden />
      <span className={`${css.carne} ${chico ? css.chico : ""} ${grande ? css.grande : ""}`}>
        <span className={css.cabeza}>
          <MonogramaEmpresa empresa={datos.empresa} size={28} />
          <span className="text-left">
            <small>Carné de ingreso</small>
            <strong>{datos.empresa?.nombre ?? "M-Ideas"}</strong>
          </span>
        </span>
        <span className={css.foto}>
          {datos.foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={datos.foto} alt="" />
          ) : <Silueta />}
        </span>
        <span className={css.holo} aria-hidden />
        <span className={css.cuerpo}>
          <span className={css.nombre}>{datos.nombre}</span>
          <span className={css.cargo}>{datos.cargo}</span>
          <span className={css.sede}>{datos.sede ?? ""}</span>
        </span>
        <span className={css.pie} aria-hidden>
          <span className={css.barras} />
          <span className={css.numero}>N.º {numeroDe(datos.nombre + datos.cargo)}</span>
        </span>
      </span>
      {children}
    </span>
  );
}

export const estilosCarne = css;
