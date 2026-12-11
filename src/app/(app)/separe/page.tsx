import type { Metadata } from "next";
import { ModuloProximo } from "@/components/modulo-proximo";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Separe" };

export default async function Pagina() {
  await exigirModulo("separe");
  return <ModuloProximo id="separe" />;
}
