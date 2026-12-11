import type { Metadata } from "next";
import { ModuloProximo } from "@/components/modulo-proximo";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Vender" };

export default async function Pagina() {
  await exigirModulo("vender");
  return <ModuloProximo id="vender" />;
}
