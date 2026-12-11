import type { Metadata } from "next";
import { ModuloProximo } from "@/components/modulo-proximo";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Caja y DIAN" };

export default async function Pagina() {
  await exigirModulo("caja");
  return <ModuloProximo id="caja" />;
}
