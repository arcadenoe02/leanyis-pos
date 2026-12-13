export type Rol = "superadmin" | "admin" | "asesor" | "contador";
export type EstadoSuscripcion = "activa" | "por_vencer" | "gracia" | "solo_lectura" | "suspendida";

export const NOMBRE_ROL: Record<Rol, string> = {
  superadmin: "Superadministrador",
  admin: "Administrador",
  asesor: "Asesor de venta",
  contador: "Contador",
};

export type Modulo = {
  id: string;
  ruta: string;
  etiqueta: string;
  roles: Rol[];
  /** "dock" = barra inferior, "rail" = barra lateral */
  lugar: "dock" | "rail";
  icono: string; // path SVG 24x24 (trazo)
  fase: number; // fase del plan en la que se construye
  descripcion: string;
};

const TODOS: Rol[] = ["superadmin", "admin", "asesor", "contador"];

export const MODULOS: Modulo[] = [
  { id: "inicio", ruta: "/inicio", etiqueta: "Inicio", roles: TODOS, lugar: "dock", fase: 1,
    icono: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
    descripcion: "Así va la joyería hoy." },
  { id: "vender", ruta: "/vender", etiqueta: "Vender", roles: ["superadmin", "admin", "asesor"], lugar: "dock", fase: 2,
    icono: "M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2",
    descripcion: "Escanea, agrega y cobra. De contado o con plan separe, con todos los medios de pago." },
  { id: "separe", ruta: "/separe", etiqueta: "Separe", roles: ["superadmin", "admin", "asesor"], lugar: "dock", fase: 2,
    icono: "M4 5h16v15H4zM4 10h16M12 13v4M10 15h4",
    descripcion: "Planes separe con abonos, vencimientos y recordatorios por WhatsApp." },
  { id: "taller", ruta: "/taller", etiqueta: "Taller", roles: ["superadmin", "admin", "asesor"], lugar: "dock", fase: 4,
    icono: "M14.5 5.5a4 4 0 0 0 4 5.5L10 19.5 6.5 16 15 7.5a4 4 0 0 0-.5-2z",
    descripcion: "Órdenes de reparación, ajustes de talla, grabados, encargos y garantías." },
  { id: "equipo", ruta: "/equipo", etiqueta: "Equipo", roles: TODOS, lugar: "dock", fase: 3,
    icono: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
    descripcion: "Entrada y salida, horarios, descanso, jornada semanal y horas extra." },
  { id: "inventario", ruta: "/inventario", etiqueta: "Inventario", roles: TODOS, lugar: "rail", fase: 2,
    icono: "M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10",
    descripcion: "Piezas con código QR y alfanumérico, peso, quilataje, stock por sede y traslados." },
  { id: "clientes", ruta: "/clientes", etiqueta: "Clientes", roles: ["superadmin", "admin", "asesor"], lugar: "rail", fase: 4,
    icono: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-5-5",
    descripcion: "Clientes, historial de compras, puntos y niveles de fidelización." },
  { id: "caja", ruta: "/caja", etiqueta: "Caja y DIAN", roles: ["superadmin", "admin", "asesor", "contador"], lugar: "rail", fase: 4,
    icono: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h4",
    descripcion: "Apertura y cierre de caja, facturación electrónica DIAN y notas crédito." },
  { id: "tienda", ruta: "/tienda", etiqueta: "Tienda en línea", roles: ["superadmin", "admin", "asesor"], lugar: "rail", fase: 5,
    icono: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
    descripcion: "Catálogo público, pedidos y asesoría por WhatsApp." },
  { id: "ajustes", ruta: "/ajustes", etiqueta: "Ajustes", roles: ["superadmin", "admin", "contador"], lugar: "rail", fase: 1,
    icono: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
    descripcion: "Empresa, sedes, equipo y mensualidad." },
];

export const modulosDe = (rol: Rol) => MODULOS.filter((m) => m.roles.includes(rol));
export const moduloPorId = (id: string) => MODULOS.find((m) => m.id === id);
export const puedeVer = (rol: Rol, id: string) => !!moduloPorId(id)?.roles.includes(rol);

/** Estados en los que la joyería puede registrar cosas nuevas. */
export const ESTADOS_ESCRITURA: EstadoSuscripcion[] = ["activa", "por_vencer", "gracia"];
