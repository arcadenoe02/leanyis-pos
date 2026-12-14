"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enviarCodigo, ingresarConApp, iniciarSesion, olvidarReciente, verificarCodigo } from "@/lib/acciones/auth";
import { CARGO, Carne, estilosCarne } from "@/components/carne/carne";
import { Boton, Campo } from "@/components/ui";
import { MonogramaEmpresa } from "@/components/logo";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";
import css from "./login.module.css";

type Rol = "superadmin" | "admin" | "asesor" | "contador";
const TARJETAS: { rol: Rol; titulo: string; texto: string; icono: string }[] = [
  { rol: "superadmin", titulo: "Superadministrador(a)", texto: "Dueña del negocio: todo el sistema, sedes y mensualidad.", icono: "M3 8l4 4 5-7 5 7 4-4-2 11H5zM5 19h14" },
  { rol: "admin", titulo: "Administrador(a)", texto: "Maneja su sede: equipo, inventario y caja.", icono: "M4 7h16v13H4zM9 7V4h6v3M4 12h16M11 12v2h2v-2" },
  { rol: "asesor", titulo: "Asesor(a) de venta", texto: "Vende, separa y atiende a los clientes.", icono: "M6 3h12l3 6-9 12L3 9zM3 9h18M9 3l3 6 3-6M12 21 9 9M12 21l3-12" },
  { rol: "contador", titulo: "Contador(a)", texto: "Reportes, facturación y nómina.", icono: "M6 3h12v18H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01M9 18h6" },
];
const SVG = ({ d, size = 22 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

/** Seis casillas para el código (un solo campo debajo, compatible con autocompletar del celular). */
function CodigoSeis({ autoFocus }: { autoFocus?: boolean }) {
  const [v, setV] = useState("");
  return (
    <label className={css.codigo}>
      <span className="sr-only">Código de 6 dígitos</span>
      <input
        name="codigo" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus={autoFocus}
        aria-label="Código de 6 dígitos"
      />
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className={`${css.casilla} ${i === v.length ? css.actual : ""} ${v[i] ? css.llena : ""}`} aria-hidden>{v[i] ?? ""}</span>
      ))}
    </label>
  );
}

/** Contraseña con ojito para verla mientras se escribe. */
function CampoClave() {
  const [ver, setVer] = useState(false);
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs text-muted">Contraseña</span>
      <span className="flex h-11 items-center gap-2.5 rounded-full border border-borde bg-input pl-4 pr-1.5 transition-[border-color,box-shadow] focus-within:border-teal focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--teal)_16%,transparent)]">
        <span className="flex text-muted"><SVG d="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4" size={16} /></span>
        <input name="password" type={ver ? "text" : "password"} autoComplete="current-password" required placeholder="••••••••"
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-text outline-none placeholder:text-muted" />
        <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? "Ocultar contraseña" : "Ver contraseña"} aria-pressed={ver} title={ver ? "Ocultar contraseña" : "Ver contraseña"}
          className="flex size-8 flex-none items-center justify-center rounded-full border-0 bg-transparent text-muted hover:bg-chip hover:text-text">
          <SVG d={ver ? "M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.4 5.2A9.7 9.7 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-3 4.2M6.2 6.2A13 13 0 0 0 2 12c1 2.5 5 7 10 7a9.6 9.6 0 0 0 4.3-1" : "M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"} size={18} />
        </button>
      </span>
    </label>
  );
}

function Error({ texto }: { texto?: string }) {
  return texto ? <p role="alert" className="m-0 rounded-2xl bg-bad-bg px-4 py-2.5 text-sm text-bad-fg">{texto}</p> : null;
}

function Marcar() {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <input type="checkbox" name="marcar" defaultChecked className="size-4 accent-[var(--teal)]" />
      Registrar mi hora de llegada
    </label>
  );
}

export type PersonaReciente = { i: number; nombre: string; rol: Rol; sede: string | null; foto: string | null; empresa: { nombre: string; slug: string } | null; correo: string };

export function FormLogin({ recientes, empresa }: { recientes: PersonaReciente[]; empresa: { nombre: string; slug: string } | null }) {
  const [rol, setRol] = useState<Rol | "mideas" | null>(null);
  const [recordado, setRecordado] = useState<number | null>(null);
  const [, quitando] = useTransition();
  const router = useRouter();
  const empresaEquipo = recientes[0]?.empresa ?? empresa;
  const persona = recientes.find((p) => p.i === recordado) ?? null;
  const [metodo, setMetodo] = useState<"correo" | "app" | "clave">("correo");
  const [email, setEmail] = useState("");
  const [envio, enviar, enviando] = useActionState(enviarCodigo, undefined);
  const [codigo, verificar, verificando] = useActionState(verificarCodigo, undefined);
  const [app, entrarApp, entrandoApp] = useActionState(ingresarConApp, undefined);
  const [clave, entrarClave, entrandoClave] = useActionState(iniciarSesion, undefined);
  const [espera, setEspera] = useState(0);
  const [codigoEnviado, setCodigoEnviado] = useState<string | null>(null);
  const ultimoEnvio = useRef<typeof envio>(undefined);

  // Cuando llega la respuesta del envío, pasa al paso del código y arranca la cuenta regresiva.
  useEffect(() => {
    if (envio === ultimoEnvio.current) return;
    ultimoEnvio.current = envio;
    if (!envio?.ok) return;
    const id = setTimeout(() => { setCodigoEnviado(envio.ok!); setEspera(60); }, 0);
    return () => clearTimeout(id);
  }, [envio]);
  useEffect(() => {
    if (espera <= 0) return;
    const id = setTimeout(() => setEspera((e) => e - 1), 1000);
    return () => clearTimeout(id);
  }, [espera]);

  const tarjeta = TARJETAS.find((t) => t.rol === rol);
  const rolForm = rol && rol !== "mideas" ? rol : "";
  const volver = () => { setRol(null); setRecordado(null); setMetodo("correo"); setCodigoEnviado(null); };
  // Correo: el del carné recordado (el servidor lo conoce) o el que se escribe
  const CampoCorreo = ({ autoFocus }: { autoFocus?: boolean }) => persona ? (
    <div className="flex items-center justify-between gap-3 rounded-full border border-borde bg-input px-4 py-2.5 text-sm">
      <input type="hidden" name="recordado" value={persona.i} />
      <span className="truncate text-muted">{persona.correo}</span>
      <button type="button" onClick={() => setRecordado(null)} className="flex-none border-0 bg-transparent p-0 text-xs text-teal-ink hover:underline">Usar otro correo</button>
    </div>
  ) : (
    <Campo etiqueta="Tu correo" name="email" type="email" autoComplete="username" required placeholder="tu@correo.com" autoFocus={autoFocus}
      value={email} onChange={(e) => setEmail(e.target.value)} icono="M4 6h16v12H4zM4 7l8 6 8-6" />
  );

  if (!rol) {
    return (
      <div className="flex flex-col gap-6">
        {recientes.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-1 text-center">
              <h2 className="m-0 text-[22px] font-light tracking-[-0.01em]">¡Hola de nuevo!</h2>
              <p className="m-0 text-sm text-muted">Toca tu carné para ingresar.</p>
            </div>
            <div className="flex flex-wrap items-start justify-center gap-x-6 gap-y-2 max-[520px]:gap-x-3">
              {recientes.map((p, n) => (
                <span key={p.correo + p.i} className="relative">
                  <button type="button" className={estilosCarne.boton} onClick={() => { setRol(p.rol); setRecordado(p.i); }} aria-label={`Ingresar como ${p.nombre}`}>
                    <Carne datos={{ nombre: p.nombre, cargo: CARGO[p.rol], sede: p.sede, foto: p.foto, empresa: p.empresa }} chico retraso={0.07 * n + 0.05} />
                  </button>
                  <button type="button" className={estilosCarne.quitar} aria-label={`Quitar el carné de ${p.nombre} de este equipo`} title="Quitar de este equipo"
                    onClick={() => quitando(async () => { await olvidarReciente(p.i); router.refresh(); })}>×</button>
                </span>
              ))}
            </div>
          </section>
        )}
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1 text-center">
            <h2 className={`m-0 font-light tracking-[-0.01em] ${recientes.length ? "text-base text-muted" : "text-[22px]"}`}>{recientes.length ? "¿Eres otra persona? Elige tu cargo" : "¿Quién eres?"}</h2>
            {!recientes.length && <p className="m-0 text-sm text-muted">Elige tu carné para ingresar.</p>}
          </div>
          <div className="flex flex-wrap items-start justify-center gap-x-6 gap-y-2 max-[520px]:gap-x-3">
            {TARJETAS.map((t, i) => (
              <button key={t.rol} type="button" className={estilosCarne.boton} onClick={() => setRol(t.rol)} aria-label={`Soy ${t.titulo}`}>
                <Carne datos={{ nombre: `Soy ${t.titulo}`, cargo: "Ingresar", sede: t.texto, empresa: empresaEquipo }}
                  chico={recientes.length > 0} retraso={0.07 * i + (recientes.length ? 0.3 : 0.08)} />
              </button>
            ))}
          </div>
        </section>
        <button type="button" onClick={() => { setRol("mideas"); setMetodo("clave"); }} className="self-center border-0 bg-transparent text-xs text-muted underline-offset-4 hover:text-text hover:underline">
          Soy de M-Ideas
        </button>
      </div>
    );
  }

  const marca = persona?.empresa ?? empresaEquipo;
  return (
    <div className={css.paso}>
    <Escena empresa={marca} />
    <div className={`${css.formulario} flex flex-col gap-5`}>
      <div className="flex items-center gap-3">
        <button type="button" onClick={volver} aria-label="Volver a las tarjetas" className="flex size-10 flex-none items-center justify-center rounded-full border-0 bg-icon-btn text-text">
          <SVG d="M19 12H5M11 6l-6 6 6 6" size={18} />
        </button>
        {tarjeta ? (
          <span className="flex items-center gap-3">
            {persona?.foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={persona.foto} alt="" className="anillo-oro size-[38px] rounded-[13px] object-cover" />
            ) : (
              <span className={`${css.gema} ${css.gemaChica}`}><SVG d={tarjeta.icono} size={18} /></span>
            )}
            <span className="flex flex-col">
              <span className="text-xs text-muted">{persona ? tarjeta.titulo : "Ingresar como"}</span>
              <span className="font-medium">{persona?.nombre ?? tarjeta.titulo}</span>
            </span>
          </span>
        ) : (
          <span className="font-medium">Panel de M-Ideas</span>
        )}
      </div>

      {rol !== "mideas" && (
        <div className={css.metodos} role="tablist" aria-label="Cómo quieres ingresar">
          {([["correo", "Código al correo"], ["app", "App autenticadora"]] as const).map(([m, t]) => (
            <button key={m} type="button" role="tab" aria-selected={metodo === m} className={metodo === m ? css.metodoActivo : ""} onClick={() => { setMetodo(m); setCodigoEnviado(null); }}>
              {t}
            </button>
          ))}
        </div>
      )}

      {metodo === "correo" && !codigoEnviado && (
        <form action={enviar} className="flex flex-col gap-4">
          <input type="hidden" name="rol" value={rolForm} />
          {CampoCorreo({ autoFocus: true })}
          <Error texto={envio?.error} />
          <Boton type="submit" disabled={enviando}>{enviando ? "Enviando…" : "Enviarme el código"}</Boton>
          <p className="m-0 text-center text-xs text-muted">Te llega un código de 6 dígitos que vence en 10 minutos.</p>
        </form>
      )}

      {metodo === "correo" && codigoEnviado && (
        <form action={verificar} className="flex flex-col gap-4">
          <input type="hidden" name="rol" value={rolForm} />
          {persona ? <input type="hidden" name="recordado" value={persona.i} /> : <input type="hidden" name="email" value={codigoEnviado} />}
          <p className="m-0 text-center text-sm text-muted">Escribe el código que enviamos a <strong className="font-medium text-text">{codigoEnviado}</strong>.</p>
          <CodigoSeis autoFocus />
          <Error texto={codigo?.error} />
          <Marcar />
          <Boton type="submit" disabled={verificando}>{verificando ? "Verificando…" : "Ingresar"}</Boton>
          <div className="flex justify-between text-xs text-muted">
            <button type="button" className="border-0 bg-transparent p-0 text-muted hover:text-text" onClick={() => setCodigoEnviado(null)}>Cambiar correo</button>
            {espera > 0 ? <span>Reenviar en {espera} s</span> : (
              <button type="submit" formAction={enviar} formNoValidate className="border-0 bg-transparent p-0 text-teal-ink hover:underline">Reenviar código</button>
            )}
          </div>
        </form>
      )}

      {metodo === "app" && (
        <form action={entrarApp} className="flex flex-col gap-4">
          <input type="hidden" name="rol" value={rolForm} />
          {CampoCorreo({})}
          <p className="m-0 text-sm text-muted">Abre Google Authenticator o Microsoft Authenticator y escribe el código de M-Ideas.</p>
          <CodigoSeis />
          <Error texto={app?.error} />
          <Marcar />
          <Boton type="submit" disabled={entrandoApp}>{entrandoApp ? "Verificando…" : "Ingresar"}</Boton>
          <p className="m-0 text-center text-xs text-muted">¿Aún no la tienes? Entra con el código al correo y actívala en Seguridad.</p>
        </form>
      )}

      {metodo === "clave" && (
        <form action={entrarClave} className="flex flex-col gap-4">
          <input type="hidden" name="rol" value={rolForm} />
          {CampoCorreo({})}
          <CampoClave />
          <Error texto={clave?.error} />
          {rol !== "mideas" && <Marcar />}
          <Boton type="submit" disabled={entrandoClave}>{entrandoClave ? "Ingresando…" : "Ingresar"}</Boton>
        </form>
      )}

      {rol !== "mideas" && metodo !== "clave" && (
        <button type="button" onClick={() => setMetodo("clave")} className="self-center border-0 bg-transparent text-xs text-muted hover:text-text">
          Usar contraseña
        </button>
      )}
    </div>
    </div>
  );
}

/** Lado izquierdo del ingreso: el logo de la joyería con halo, destellos y brillo. */
function Escena({ empresa }: { empresa: { nombre: string; slug: string } | null }) {
  const nombre = empresa?.nombre ?? NOMBRE_PLATAFORMA;
  return (
    <aside className={css.escena} aria-hidden>
      <span className={css.aurora} />
      <span className={css.rejilla} />
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={css.destello} style={{ ["--i" as string]: i }} />)}
      <span className={css.logo}>
        <span className={css.halo} />
        <span className={css.orbita}><span /></span>
        <MonogramaEmpresa empresa={empresa} size={132} />
      </span>
      <span className={css.marca}>
        <strong>{nombre}</strong>
        <small>{empresa ? "Bienvenida a tu joyería" : "Sistema para joyerías"}</small>
      </span>
    </aside>
  );
}
