import type { Metadata } from "next";
import { ModuloProximo } from "@/components/modulo-proximo";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Equipo" };

export default async function Pagina() {
  await exigirModulo("equipo");
  return <ModuloProximo id="equipo" />;
}
