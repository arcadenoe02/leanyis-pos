import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Tarjeta({ children, className, delay = 0, as: Tag = "section" }: {
  children: ReactNode; className?: string; delay?: number; as?: "section" | "div" | "article";
}) {
  return (
    <Tag
      className={cx("animate-bi flex flex-col gap-3.5 rounded-3xl border border-borde bg-card p-5 shadow-suave", className)}
      style={{ animationDelay: `${delay}s` }}
    >
      {children}
    </Tag>
  );
}

export function TituloTarjeta({ titulo, sub, children }: { titulo: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="flex flex-col gap-0.5">
        <span className="text-base font-medium">{titulo}</span>
        {sub && <span className="text-xs text-muted">{sub}</span>}
      </span>
      {children}
    </div>
  );
}

type Variante = "primario" | "fantasma" | "oscuro" | "peligro";
const VARIANTES: Record<Variante, string> = {
  primario: "border-0 bg-teal text-white font-medium hover:bg-teal-hover",
  fantasma: "border border-ghost-border bg-ghost text-text hover:bg-chip",
  oscuro: "border-0 bg-av text-av-text font-medium",
  peligro: "border-0 bg-bad-bg text-bad-fg font-medium",
};

export function Boton({ variante = "primario", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      {...props}
      className={cx("inline-flex h-[42px] items-center justify-center gap-2 rounded-full px-[18px] text-sm transition-colors", VARIANTES[variante], className)}
    />
  );
}

export function Campo({ etiqueta, icono, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; icono?: string }) {
  return (
    <label className={cx("flex flex-col gap-1.5", className)}>
      <span className="text-xs text-muted">{etiqueta}</span>
      <span className="flex h-11 items-center gap-2.5 rounded-full border border-borde bg-input px-4 transition-[border-color,box-shadow] focus-within:border-teal focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--teal)_16%,transparent)]">
        {icono && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" className="flex-none text-muted">
            <path d={icono} />
          </svg>
        )}
        <input {...props} className="min-w-0 flex-1 border-0 bg-transparent text-sm text-text outline-none placeholder:text-muted" />
      </span>
    </label>
  );
}

export function Selector({ etiqueta, children, className, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { etiqueta: string }) {
  return (
    <label className={cx("flex flex-col gap-1.5", className)}>
      <span className="text-xs text-muted">{etiqueta}</span>
      <select {...props} className="h-11 rounded-full border border-borde bg-input px-4 text-sm text-text outline-none focus:border-teal">
        {children}
      </select>
    </label>
  );
}

export type Tono = "ok" | "warn" | "bad" | "neutro";
const TONOS: Record<Tono, string> = {
  ok: "bg-teal-soft text-teal-ink",
  warn: "bg-warn-bg text-warn-fg",
  bad: "bg-bad-bg text-bad-fg",
  neutro: "bg-chip text-text",
};
export function Pildora({ tono = "neutro", children }: { tono?: Tono; children: ReactNode }) {
  return <span className={cx("inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium", TONOS[tono])}>{children}</span>;
}

export function Icono({ d, size = 16, className }: { d: string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  );
}

export function Pestanas({ items }: { items: { etiqueta: string; activa?: boolean; href?: string }[] }) {
  return (
    <div className="animate-bi flex gap-6 overflow-x-auto border-b border-line ns" style={{ animationDelay: ".05s" }}>
      {items.map((i) =>
        i.href ? (
          <a key={i.etiqueta} href={i.href} className={cx("whitespace-nowrap pb-3 no-underline", i.activa ? "border-b-[1.5px] border-text font-medium text-text" : "text-muted hover:text-text")}>
            {i.etiqueta}
          </a>
        ) : (
          <span key={i.etiqueta} className={cx("whitespace-nowrap pb-3", i.activa ? "border-b-[1.5px] border-text font-medium" : "text-muted")}>
            {i.etiqueta}
          </span>
        ),
      )}
    </div>
  );
}

export function Intro({ children, acciones }: { children: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="animate-bi flex flex-wrap items-center justify-between gap-3">
      <p className="m-0 text-[15px] text-muted">{children}</p>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  );
}

export function Mensaje({ tono = "neutro", children }: { tono?: Tono; children: ReactNode }) {
  return <p role="status" className={cx("m-0 rounded-2xl px-4 py-3 text-sm", TONOS[tono])}>{children}</p>;
}

export const formatoCOP = (v: number) => "$" + Math.round(v).toLocaleString("es-CO");
export const formatoFecha = (iso: string) =>
  new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
