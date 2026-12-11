import type { Metadata } from "next";
import { ModuloProximo } from "@/components/modulo-proximo";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Tienda en línea" };

export default async function Pagina() {
  await exigirModulo("tienda");
  return <ModuloProximo id="tienda" />;
}
