import { cookies } from "next/headers";
import { LamparaCliente } from "@/components/lampara";

/** Lee el tema guardado en la cookie para que la lámpara arranque en el estado correcto. */
export async function Lampara() {
  const oscuro = (await cookies()).get("tema")?.value === "oscuro";
  return <LamparaCliente inicialOscuro={oscuro} />;
}
