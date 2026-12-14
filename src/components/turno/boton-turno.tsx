"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { guardarAlarmas, iniciarMiTurno, iniciarPausa, salirDelTurno, terminarPausa } from "@/lib/acciones/turnos";
import css from "./turno.module.css";

type Tipo = "almuerzo" | "break";
type Alarma = { tipo: Tipo; hora: string };
export type TurnoVivo = {
  abierto: boolean;
  turno_id?: string;
  entrada_at?: string;
  fin_previsto?: string;
  alarmas?: Alarma[];
  almuerzo_min: number;
  break_min: number;
  pausa?: { tipo: Tipo; inicio_at: string; minutos: number } | null;
  pausas?: { tipo: Tipo; inicio_at: string; fin_at: string | null }[];
};

const DESEOS = [
  "Que cada cliente salga brillando como las joyas que le muestres.",
  "Hoy es un gran día para cerrar esa venta que estabas esperando.",
  "Tu sonrisa también es parte de la vitrina. ¡A vender!",
  "Que el oro de hoy se convierta en metas cumplidas.",
  "Cada pieza tiene a su dueña: hoy tú las vas a encontrar.",
  "Buenas ventas, buena energía y clientes felices. ¡Tú puedes!",
  "Que hoy las esmeraldas se vendan solas… y con tu ayuda, mejor.",
];
const MOTIVOS = ["Cita médica", "Calamidad familiar", "Permiso de la administración", "Me siento mal", "Diligencia personal"];
const NOMBRE: Record<Tipo, string> = { almuerzo: "Almuerzo", break: "Break" };
const ICONO = {
  almuerzo: "M5 3v8a3 3 0 0 0 3 3v7M8 3v6M11 3v8a3 3 0 0 1-3 3M17 3c-2 2-3 4.5-3 8h3v10",
  break: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M11 3v3M14 3v3",
  salida: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3",
  reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  campana: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  play: "M7 4l13 8-13 8z",
};
const Svg = ({ d, size = 20 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

// ---------- Reloj compartido (sin desajustes entre servidor y navegador) ----------
const suscriptores = new Set<() => void>();
let intervalo: ReturnType<typeof setInterval> | null = null;
function suscribir(cb: () => void) {
  suscriptores.add(cb);
  if (!intervalo) intervalo = setInterval(() => suscriptores.forEach((f) => f()), 1000);
  return () => { suscriptores.delete(cb); if (!suscriptores.size && intervalo) { clearInterval(intervalo); intervalo = null; } };
}
const useAhora = () => useSyncExternalStore(suscribir, () => Math.floor(Date.now() / 1000) * 1000, () => 0);

const horaBog = (ms: number) => new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", hour: "numeric", minute: "2-digit", hour12: true }).format(ms);
const hhmmBog = (ms: number) => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
const duracion = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
};
const reloj = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const sumarHora = (iso: string, horas: number) => {
  const t = new Date(iso).getTime() + horas * 3600e3;
  const [h, m] = hhmmBog(t).split(":").map(Number);
  return `${String(h).padStart(2, "0")}:${m! < 30 ? "00" : "30"}`;
};

/** Campanita suave con Web Audio (sin archivos). */
function sonar() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1318.5, 1760].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 1.3);
    });
  } catch { /* sin audio */ }
}
function notificar(titulo: string, cuerpo: string) {
  try { if ("Notification" in window && Notification.permission === "granted") new Notification(titulo, { body: cuerpo, tag: titulo }); } catch { /* sin notificaciones */ }
}

type Aviso = { clave: string; titulo: string; texto: string; tipo?: Tipo | "fin" };

export function BotonTurno({ turno, nombre }: { turno: TurnoVivo; nombre: string }) {
  const ahora = useAhora();
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<"menu" | "salida" | "alarmas">("menu");
  const [error, setError] = useState<string | null>(null);
  const [bienvenida, setBienvenida] = useState(false);
  const [despedida, setDespedida] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [motivo, setMotivo] = useState("");
  const [alarmas, setAlarmas] = useState<Alarma[]>(turno.alarmas ?? []);
  const deseo = useMemo(() => DESEOS[Math.abs([...(turno.turno_id ?? "x")].reduce((a, c) => a + c.charCodeAt(0), 0)) % DESEOS.length], [turno.turno_id]);
  const primerNombre = nombre.split(/\s+/)[0];

  const entrada = turno.entrada_at ? new Date(turno.entrada_at).getTime() : 0;
  const fin = turno.fin_previsto ? new Date(turno.fin_previsto).getTime() : 0;
  const pausa = turno.pausa ?? null;
  const finPausa = pausa ? new Date(pausa.inicio_at).getTime() + pausa.minutos * 60000 : 0;
  const yaAlmorzo = (turno.pausas ?? []).some((p) => p.tipo === "almuerzo");
  const progreso = turno.abierto && ahora ? Math.min(1, Math.max(0, (ahora - entrada) / Math.max(1, fin - entrada))) : 0;
  const anticipada = turno.abierto && ahora > 0 && ahora < fin - 10 * 60000;

  // Bienvenida una vez por turno
  useEffect(() => {
    if (!turno.abierto || !turno.turno_id) return;
    const clave = `turno:bienvenida:${turno.turno_id}`;
    if (localStorage.getItem(clave)) return;
    const id = setTimeout(() => {
      localStorage.setItem(clave, "1");
      if (!(turno.alarmas ?? []).length && turno.entrada_at) {
        setAlarmas([{ tipo: "break", hora: sumarHora(turno.entrada_at, 2) }, { tipo: "almuerzo", hora: sumarHora(turno.entrada_at, 4) }, { tipo: "break", hora: sumarHora(turno.entrada_at, 6.5) }]);
      }
      setBienvenida(true);
    }, 0);
    return () => clearTimeout(id);
  }, [turno.abierto, turno.turno_id, turno.alarmas, turno.entrada_at]);

  // Motor de alarmas: revisa cada segundo con el reloj compartido
  const ultimaRevision = useRef(0);
  useEffect(() => {
    if (!ahora || !turno.abierto || ahora - ultimaRevision.current < 5000) return;
    ultimaRevision.current = ahora;
    const hhmm = hhmmBog(ahora);
    const disparar = (a: Aviso) => {
      const k = `turno:alarma:${turno.turno_id}:${a.clave}`;
      if (localStorage.getItem(k)) return;
      localStorage.setItem(k, "1");
      sonar(); notificar(a.titulo, a.texto);
      setTimeout(() => setAviso(a), 0);
    };
    if (pausa) {
      if (ahora >= finPausa) disparar({ clave: `finpausa:${pausa.inicio_at}`, titulo: `Tu ${NOMBRE[pausa.tipo].toLowerCase()} terminó`, texto: "Toca «Volver al turno» para seguir vendiendo." });
      return;
    }
    for (const a of turno.alarmas ?? []) {
      const [h, m] = a.hora.split(":").map(Number);
      const [ah, am] = hhmm.split(":").map(Number);
      const dif = ah! * 60 + am! - (h! * 60 + m!);
      if (dif >= 0 && dif <= 2 && !(a.tipo === "almuerzo" && yaAlmorzo)) {
        disparar({ clave: `${a.tipo}:${a.hora}`, tipo: a.tipo, titulo: a.tipo === "almuerzo" ? `¡Hora de almorzar, ${primerNombre}!` : "¡Hora de tu break!", texto: `Tienes ${a.tipo === "almuerzo" ? turno.almuerzo_min : turno.break_min} minutos. Inícialo aquí para que quede registrado.` });
      }
    }
    if (ahora >= fin && fin) disparar({ clave: "fin", tipo: "fin", titulo: "Tu turno terminó", texto: `¡Gracias por tu trabajo hoy, ${primerNombre}! Marca tu salida cuando cierres.` });
  }, [ahora, turno, pausa, finPausa, yaAlmorzo, fin, primerNombre]);

  const ejecutar = (fn: () => Promise<{ ok?: boolean; error?: string }>, despues?: () => void) => {
    setError(null);
    iniciar(async () => {
      const r = await fn();
      if (r.error) { setError(r.error); return; }
      despues?.();
      router.refresh();
    });
  };

  const pedirPermiso = () => { try { if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission(); } catch { /* */ } };
  const guardar = (lista: Alarma[], despues?: () => void) => { pedirPermiso(); ejecutar(() => guardarAlarmas(lista.filter((a) => /^\d{2}:\d{2}$/.test(a.hora))), despues); };
  const cerrar = () => { setAbierto(false); setVista("menu"); setError(null); setMotivo(""); };

  // ---------- Botón ----------
  const estado = !turno.abierto ? "fuera" : pausa ? pausa.tipo : "turno";
  const etiqueta = !turno.abierto ? "Iniciar turno" : pausa ? `${NOMBRE[pausa.tipo]} · ${ahora ? reloj(finPausa - ahora) : "…"}` : ahora ? `En turno · ${duracion(ahora - entrada)}` : "En turno";

  return (
    <>
      <button type="button" className={`${css.boton} ${css[estado]}`} style={{ ["--p" as string]: progreso }}
        onClick={() => (turno.abierto ? setAbierto(true) : ejecutar(iniciarMiTurno))} disabled={enviando} aria-label={etiqueta} aria-haspopup="dialog">
        <span className={css.anillo}><Svg d={pausa ? ICONO[pausa.tipo] : turno.abierto ? ICONO.reloj : ICONO.play} size={18} /></span>
        <span className={css.texto}>{enviando && !turno.abierto ? "Iniciando…" : etiqueta}</span>
      </button>

      {/* Pausa en curso: pantalla de descanso */}
      {pausa && (
        <div className={css.pausa} role="dialog" aria-modal="true" aria-label={`En ${NOMBRE[pausa.tipo].toLowerCase()}`}>
          <div className={css.pausaCaja}>
            <span className={css.pausaRing} style={{ ["--p" as string]: ahora ? Math.min(1, (ahora - new Date(pausa.inicio_at).getTime()) / (pausa.minutos * 60000)) : 0 }}>
              <span className={css.pausaIcono}><Svg d={ICONO[pausa.tipo]} size={30} /></span>
            </span>
            <span className="text-sm uppercase tracking-[0.2em] opacity-70">{pausa.tipo === "almuerzo" ? "Buen provecho" : "Respira un momento"}</span>
            <strong className={css.pausaReloj}>{ahora ? (finPausa > ahora ? reloj(finPausa - ahora) : `+${reloj(ahora - finPausa)}`) : "…"}</strong>
            <span className="text-sm opacity-80">{finPausa > ahora ? `Vuelves a las ${horaBog(finPausa)}` : "Tu tiempo de pausa terminó"}</span>
            {error && <span className={css.error}>{error}</span>}
            <button type="button" className={css.volver} disabled={enviando} onClick={() => ejecutar(terminarPausa)}>
              {enviando ? "Un momento…" : "Volver al turno"}
            </button>
          </div>
        </div>
      )}

      {/* Menú del turno */}
      {abierto && !pausa && turno.abierto && (
        <div className={css.fondo} onClick={cerrar}>
          <div className={css.hoja} role="dialog" aria-modal="true" aria-label="Mi turno" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <span className="flex flex-col">
                <span className="text-xs uppercase tracking-[0.18em] text-muted">Mi turno</span>
                <strong className="text-lg font-medium">{vista === "salida" ? "¿Terminas tu turno?" : vista === "alarmas" ? "Mis alarmas" : "¿Qué deseas hacer?"}</strong>
              </span>
              <button type="button" onClick={cerrar} aria-label="Cerrar" className="flex size-9 items-center justify-center rounded-full border-0 bg-chip text-text"><Svg d="M6 6l12 12M18 6 6 18" size={16} /></button>
            </div>

            <Linea entrada={entrada} fin={fin} ahora={ahora} pausas={turno.pausas ?? []} alarmas={turno.alarmas ?? []} />

            {vista === "menu" && (
              <>
                <div className={css.opciones}>
                  <button type="button" className={css.opcion} disabled={enviando || yaAlmorzo} onClick={() => ejecutar(() => iniciarPausa("almuerzo"), cerrar)}>
                    <span className={`${css.opIcono} ${css.opAlmuerzo}`}><Svg d={ICONO.almuerzo} /></span>
                    <strong>Almuerzo</strong><small>{yaAlmorzo ? "Ya almorzaste" : `${turno.almuerzo_min} min`}</small>
                  </button>
                  <button type="button" className={css.opcion} disabled={enviando} onClick={() => ejecutar(() => iniciarPausa("break"), cerrar)}>
                    <span className={`${css.opIcono} ${css.opBreak}`}><Svg d={ICONO.break} /></span>
                    <strong>Break</strong><small>{turno.break_min} min</small>
                  </button>
                  <button type="button" className={css.opcion} disabled={enviando} onClick={() => setVista("salida")}>
                    <span className={`${css.opIcono} ${css.opSalida}`}><Svg d={ICONO.salida} /></span>
                    <strong>Salida</strong><small>Termina a las {fin ? horaBog(fin) : "…"}</small>
                  </button>
                </div>
                <button type="button" onClick={() => { setAlarmas(turno.alarmas ?? []); setVista("alarmas"); }} className="flex items-center justify-center gap-2 self-center border-0 bg-transparent text-sm text-teal-ink">
                  <Svg d={ICONO.campana} size={16} /> {(turno.alarmas ?? []).length ? `Mis alarmas (${(turno.alarmas ?? []).length})` : "Programar alarmas"}
                </button>
              </>
            )}

            {vista === "alarmas" && (
              <EditorAlarmas alarmas={alarmas} setAlarmas={setAlarmas} enviando={enviando}
                onGuardar={() => guardar(alarmas, () => setVista("menu"))} onVolver={() => setVista("menu")} />
            )}

            {vista === "salida" && (
              <div className="flex flex-col gap-3">
                {anticipada ? (
                  <>
                    <p className={css.advertencia}>
                      Tu turno termina a las <strong>{horaBog(fin)}</strong> (faltan {duracion(fin - ahora)}). Si sales ahora, cuéntanos el motivo. La administración recibe un aviso.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {MOTIVOS.map((m) => (
                        <button key={m} type="button" onClick={() => setMotivo(m)} className={`${css.chip} ${motivo === m ? css.chipActivo : ""}`}>{m}</button>
                      ))}
                    </div>
                    <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} rows={3} placeholder="Escribe el motivo de tu salida"
                      className="rounded-2xl border border-borde bg-input p-3 text-sm text-text" />
                  </>
                ) : (
                  <p className="m-0 text-sm text-muted">¡Completaste tu turno! Hoy trabajaste {ahora ? duracion(ahora - entrada) : "…"}.</p>
                )}
                <button type="button" className={css.confirmar} disabled={enviando || (anticipada && motivo.trim().length < 4)}
                  onClick={() => ejecutar(() => salirDelTurno(motivo), () => { cerrar(); setDespedida(ahora ? duracion(ahora - entrada) : ""); })}>
                  {enviando ? "Registrando…" : anticipada ? "Salir con este motivo" : "Marcar mi salida"}
                </button>
                <button type="button" onClick={() => setVista("menu")} className="self-center border-0 bg-transparent text-sm text-muted">Mejor sigo en mi turno</button>
              </div>
            )}
            {error && <span className={css.error}>{error}</span>}
          </div>
        </div>
      )}

      {/* Bienvenida al turno */}
      {bienvenida && turno.abierto && !pausa && (
        <div className={css.fondo}>
          <div className={`${css.hoja} ${css.bienvenida}`} role="dialog" aria-modal="true" aria-label="Bienvenida al turno">
            <span className={css.brillo} aria-hidden />
            <span className="text-xs uppercase tracking-[0.2em] text-muted">Tu turno empezó a las {horaBog(entrada)}</span>
            <strong className="text-[26px] font-light leading-tight">¡Bienvenida, {primerNombre}!</strong>
            <p className={css.deseo}>{deseo}</p>
            <span className="text-sm text-muted">Tu turno termina a las <strong className="font-medium text-text">{horaBog(fin)}</strong>. Programa tus alarmas: te avisamos aquí mismo, sin salir de la app.</span>
            <EditorAlarmas alarmas={alarmas} setAlarmas={setAlarmas} enviando={enviando} compacto
              onGuardar={() => guardar(alarmas, () => setBienvenida(false))} onVolver={() => setBienvenida(false)} textoGuardar="Guardar y a vender" textoVolver="Ahora no" />
            {error && <span className={css.error}>{error}</span>}
          </div>
        </div>
      )}

      {/* Alarma sonando */}
      {aviso && (
        <div className={css.fondo}>
          <div className={`${css.hoja} ${css.alarma}`} role="alertdialog" aria-modal="true" aria-label={aviso.titulo}>
            <span className={css.campana}><Svg d={ICONO.campana} size={28} /></span>
            <strong className="text-xl font-medium">{aviso.titulo}</strong>
            <p className="m-0 text-sm text-muted">{aviso.texto}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {(aviso.tipo === "almuerzo" || aviso.tipo === "break") && !pausa && (
                <button type="button" className={css.confirmar} disabled={enviando} onClick={() => ejecutar(() => iniciarPausa(aviso.tipo as Tipo), () => setAviso(null))}>
                  Iniciar {NOMBRE[aviso.tipo].toLowerCase()}
                </button>
              )}
              {aviso.tipo === "fin" && (
                <button type="button" className={css.confirmar} onClick={() => { setAviso(null); setAbierto(true); setVista("salida"); }}>Marcar salida</button>
              )}
              <button type="button" className={css.secundario} onClick={() => setAviso(null)}>{aviso.tipo ? "Más tarde" : "Entendido"}</button>
            </div>
            {error && <span className={css.error}>{error}</span>}
          </div>
        </div>
      )}

      {despedida !== null && (
        <div className={css.fondo} onClick={() => setDespedida(null)}>
          <div className={`${css.hoja} ${css.alarma}`} role="dialog" aria-modal="true" aria-label="Salida registrada">
            <strong className="text-xl font-medium">¡Gracias, {primerNombre}!</strong>
            <p className="m-0 text-sm text-muted">Tu salida quedó registrada{despedida ? ` después de ${despedida} de turno` : ""}. ¡Descansa!</p>
            <button type="button" className={css.secundario} onClick={() => setDespedida(null)}>Cerrar</button>
          </div>
        </div>
      )}
    </>
  );
}

/** Línea de tiempo del turno con pausas y alarmas. */
function Linea({ entrada, fin, ahora, pausas, alarmas }: { entrada: number; fin: number; ahora: number; pausas: NonNullable<TurnoVivo["pausas"]>; alarmas: Alarma[] }) {
  if (!entrada || !fin || !ahora) return <div className={css.linea} />;
  const total = Math.max(1, fin - entrada);
  const pos = (t: number) => `${Math.min(100, Math.max(0, ((t - entrada) / total) * 100))}%`;
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(entrada);
  return (
    <div className="flex flex-col gap-1.5">
      <div className={css.linea}>
        <span className={css.lineaHecha} style={{ width: pos(ahora) }} />
        {pausas.map((p) => (
          <span key={p.inicio_at} className={`${css.lineaPausa} ${p.tipo === "almuerzo" ? css.opAlmuerzo : css.opBreak}`}
            style={{ left: pos(new Date(p.inicio_at).getTime()), width: `calc(${pos(p.fin_at ? new Date(p.fin_at).getTime() : ahora)} - ${pos(new Date(p.inicio_at).getTime())})` }} />
        ))}
        {alarmas.map((a) => (
          <span key={a.tipo + a.hora} className={css.lineaAlarma} title={`${NOMBRE[a.tipo]} ${a.hora}`}
            style={{ left: pos(((t) => (t < entrada - 3600e3 ? t + 864e5 : t))(new Date(`${dia}T${a.hora}:00-05:00`).getTime())) }} />
        ))}
        <span className={css.lineaAhora} style={{ left: pos(ahora) }} />
      </div>
      <div className="flex justify-between text-[11px] text-muted"><span>{horaBog(entrada)}</span><span>{horaBog(fin)}</span></div>
    </div>
  );
}

function EditorAlarmas({ alarmas, setAlarmas, onGuardar, onVolver, enviando, compacto, textoGuardar = "Guardar alarmas", textoVolver = "Volver" }: {
  alarmas: Alarma[]; setAlarmas: (a: Alarma[]) => void; onGuardar: () => void; onVolver: () => void; enviando: boolean; compacto?: boolean; textoGuardar?: string; textoVolver?: string;
}) {
  const cambiar = (i: number, a: Partial<Alarma>) => setAlarmas(alarmas.map((x, j) => (j === i ? { ...x, ...a } : x)));
  return (
    <div className={`flex flex-col gap-2 ${compacto ? "" : "pt-1"}`}>
      {alarmas.map((a, i) => (
        <div key={i} className={css.alarmaFila}>
          <select value={a.tipo} onChange={(e) => cambiar(i, { tipo: e.target.value as Tipo })} aria-label="Tipo de alarma">
            <option value="almuerzo">Almuerzo</option>
            <option value="break">Break</option>
          </select>
          <input type="time" value={a.hora} onChange={(e) => cambiar(i, { hora: e.target.value })} aria-label="Hora" />
          <button type="button" onClick={() => setAlarmas(alarmas.filter((_, j) => j !== i))} aria-label="Quitar alarma"><Svg d="M6 6l12 12M18 6 6 18" size={14} /></button>
        </div>
      ))}
      {alarmas.length < 6 && (
        <button type="button" onClick={() => setAlarmas([...alarmas, { tipo: "break", hora: "" }])} className="self-start border-0 bg-transparent text-sm text-teal-ink">+ Agregar alarma</button>
      )}
      <div className="mt-1 flex justify-end gap-2">
        <button type="button" className={css.secundario} onClick={onVolver}>{textoVolver}</button>
        <button type="button" className={css.confirmar} disabled={enviando} onClick={onGuardar}>{enviando ? "Guardando…" : textoGuardar}</button>
      </div>
    </div>
  );
}
