import type { Metadata } from "next";
import { ModuloProximo } from "@/components/modulo-proximo";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Taller" };

export default async function Pagina() {
  await exigirModulo("taller");
  return <ModuloProximo id="taller" />;
}
