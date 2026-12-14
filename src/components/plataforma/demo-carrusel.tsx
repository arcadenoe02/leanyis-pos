"use client";

import { useTransition } from "react";
import { CarruselCarnes, type ItemCarrusel } from "@/components/carne/carrusel";
import { entrarDemo } from "@/lib/acciones/demo";

/** Carrusel de carnés para entrar a la empresa demo con un rol. */
export function DemoCarrusel({ items }: { items: ItemCarrusel[] }) {
  const [ocupado, iniciar] = useTransition();
  return <CarruselCarnes items={items} ocupado={ocupado} onElegir={(clave) => iniciar(async () => { await entrarDemo(clave.replace(/^demo:/, "")); })} />;
}
