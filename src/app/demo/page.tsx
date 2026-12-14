import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_DEMO } from "@/lib/demo-invitados";

/** Vuelve a los carnés de la demo con el enlace que este navegador ya usó. */
export default async function Demo() {
  const token = (await cookies()).get(COOKIE_DEMO)?.value;
  redirect(token ? `/demo/${token}` : "/demo/vencido");
}
