import Link from "next/link";
import { redirect } from "next/navigation";
import { BannerSuscripcion } from "@/components/banner-suscripcion";
import { BarraPlan } from "@/components/plan/barra-plan";
import { Encabezado } from "@/components/encabezado";
import { Lampara } from "@/components/lampara-tema";
import { Dock, Rail, type Accion } from "@/components/navegacion";
import { MenuVista } from "@/components/plataforma/menu-vista";
import { BarraNavegacion } from "@/components/navegando";
import { Icono } from "@/components/ui";
import { BotonTurno, type TurnoVivo } from "@/components/turno/boton-turno";
import { AlertasEquipo, type AlertaEquipo } from "@/components/turno/alertas-equipo";
import { crearClienteServidor } from "@/lib/supabase/server";
import { cerrarSesion } from "@/lib/acciones/auth";
import { modulosDe, NOMBRE_ROL, puedeVer } from "@/lib/permisos";
import { esPlataformaAdmin, obtenerSesion } from "@/lib/sesion";

const ACCIONES: (Accion & { modulo: string })[] = [
  { modulo: "vender", etiqueta: "Nueva venta", ruta: "/vender", icono: "M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2" },
  { modulo: "inventario", etiqueta: "Escanear QR", ruta: "/inventario", icono: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z" },
  { modulo: "separe", etiqueta: "Registrar abono", ruta: "/separe", icono: "M4 5h16v15H4zM4 10h16M12 13v4M10 15h4" },
  { modulo: "taller", etiqueta: "Orden de taller", ruta: "/taller", icono: "M14.5 5.5a4 4 0 0 0 4 5.5L10 19.5 6.5 16 15 7.5a4 4 0 0 0-.5-2z" },
  { modulo: "equipo", etiqueta: "Marcar turno", ruta: "/equipo", icono: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" },
];

const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const sesion = await obtenerSesion();
  if (!sesion) {
    if (await esPlataformaAdmin()) redirect("/plataforma");
    redirect("/salir?e=perfil");
  }
  if (sesion.equipo.estado === "sin_llave") redirect("/api/equipo");
  if (sesion.equipo.estado !== "ok") redirect("/acceso");
  const rol = sesion.perfil.rol;
  const mods = modulosDe(rol);
  const dock = mods.filter((m) => m.lugar === "dock").map(({ id, ruta, etiqueta }) => ({ id, ruta, etiqueta: id === "equipo" && rol === "asesor" ? "Mi turno" : etiqueta }));
  const rail = mods.filter((m) => m.lugar === "rail").map(({ id, ruta, etiqueta, icono }) => ({ id, ruta, etiqueta, icono }));
  const supabase = await crearClienteServidor();
  const [{ data: turnoVivo }, { data: alertas }] = await Promise.all([
    rol === "asesor" ? supabase.rpc("mi_turno_en_vivo") : Promise.resolve({ data: null }),
    rol === "superadmin" || rol === "admin"
      ? supabase.from("alertas_equipo").select("id, tipo, mensaje, motivo, created_at").eq("vista", false).order("created_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: null }),
  ]);
  const acciones = ACCIONES.filter((a) => puedeVer(rol, a.modulo)).map(({ etiqueta, ruta, icono }) => ({ etiqueta, ruta, icono }));

  return (
    <div className="relative px-4 pb-[130px] pt-5">
      <BarraNavegacion />
      <Encabezado
        empresa={sesion.empresa}
        acciones={
          <>
            <Lampara />
            <Link href="/seguridad" aria-label="Seguridad y app autenticadora" title="Seguridad"
              className="flex size-10 items-center justify-center rounded-full bg-icon-btn text-text no-underline">
              <Icono d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9.5 12l1.8 1.8L15 10" size={17} />
            </Link>
            {sesion.esPlataforma || sesion.esInvitadoDemo ? (
              <Link href={sesion.esPlataforma ? "/plataforma/demo" : "/demo"} aria-label="Salir de este carné de la demo" title="Cambiar de carné o volver a Plataforma"
                className="flex h-10 items-center gap-1.5 rounded-full bg-icon-btn px-3.5 text-sm text-text no-underline">
                <Icono d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" size={14} /> Cambiar carné
              </Link>
            ) : (
            <form action={cerrarSesion}>
              <button
                type="submit"
                aria-label="Cerrar sesión"
                title={`Cerrar sesión · ${sesion.perfil.nombre} · ${NOMBRE_ROL[rol]}`}
                className="flex h-10 items-center gap-1 rounded-full border-0 bg-icon-btn py-0 pl-0 pr-2.5 text-text"
              >
                {sesion.perfil.foto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sesion.perfil.foto} alt="" className="size-10 rounded-full object-cover" />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded-full bg-av text-[13px] font-medium text-av-text">{iniciales(sesion.perfil.nombre)}</span>
                )}
                <Icono d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" size={14} />
              </button>
            </form>
            )}
          </>
        }
      />
      <Rail modulos={rail} />
      <main className="vidrio relative z-[2] mx-auto mt-[-44px] box-border max-w-[1220px] rounded-[40px] border border-borde bg-panel px-[clamp(16px,2.4vw,28px)] pb-7 pt-[76px] shadow-suave max-[860px]:mx-2.5 max-[860px]:mt-3.5 max-[860px]:pt-6 min-[861px]:ml-[max(96px,calc((100%-1220px)/2))] min-[861px]:mr-[max(20px,calc((100%-1220px)/2))]">
        {sesion.suscripcion && (rol === "superadmin" || rol === "admin") && (
          <BarraPlan s={sesion.suscripcion} esDueña={rol === "superadmin"} />
        )}
        {sesion.esPlataforma && (
          <p className="m-0 mb-4 rounded-2xl bg-chip px-4 py-2.5 text-sm text-muted">
            Estás en la <strong className="font-medium text-text">empresa demo</strong> como {NOMBRE_ROL[rol]}. Los datos son ficticios; cambia de rol con el menú de la derecha.
          </p>
        )}
        {sesion.esInvitadoDemo && (
          <p className="m-0 mb-4 rounded-2xl bg-chip px-4 py-2.5 text-sm text-muted">
            Estás en la <strong className="font-medium text-text">demo</strong> como {NOMBRE_ROL[rol]}. Los datos son de ejemplo: prueba todo con tranquilidad. Con «Cambiar carné» ves el sistema desde otro cargo.
          </p>
        )}
        <BannerSuscripcion sesion={sesion} />
        {alertas && <AlertasEquipo alertas={alertas as AlertaEquipo[]} />}
        {children}
      </main>
      {sesion.esPlataforma && <MenuVista rolActual={rol} />}
      {turnoVivo && <BotonTurno turno={turnoVivo as TurnoVivo} nombre={sesion.perfil.nombre} />}
      <Dock modulos={dock} acciones={sesion.puedeEscribir ? acciones : []} />
    </div>
  );
}
