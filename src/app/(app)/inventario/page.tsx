import type { Metadata } from "next";
import { ModuloProximo } from "@/components/modulo-proximo";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Inventario" };

export default async function Pagina() {
  await exigirModulo("inventario");
  return <ModuloProximo id="inventario" />;
}
