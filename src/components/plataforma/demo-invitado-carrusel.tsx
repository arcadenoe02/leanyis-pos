"use client";

import { useTransition } from "react";
import { CarruselCarnes, type ItemCarrusel } from "@/components/carne/carrusel";
import { entrarDemoInvitado } from "@/lib/acciones/demo-invitados";

/** Carrusel para quien abre un enlace de invitación a la demo. */
export function DemoInvitadoCarrusel({ token, items }: { token: string; items: ItemCarrusel[] }) {
  const [ocupado, iniciar] = useTransition();
  return <CarruselCarnes items={items} ocupado={ocupado} onElegir={(clave) => iniciar(async () => { await entrarDemoInvitado(token, clave.replace(/^demo:/, "")); })} />;
}
