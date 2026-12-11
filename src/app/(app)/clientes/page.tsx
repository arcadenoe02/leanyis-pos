import type { Metadata } from "next";
import { ModuloProximo } from "@/components/modulo-proximo";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Clientes" };

export default async function Pagina() {
  await exigirModulo("clientes");
  return <ModuloProximo id="clientes" />;
}
