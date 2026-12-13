import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { formatoCOP } from "@/components/ui";
import { BotonImprimir } from "@/components/boton-imprimir";
import { qrSvg } from "@/lib/qr";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Etiquetas QR" };

/** Hoja de etiquetas para imprimir (papel adhesivo o impresora térmica de etiquetas). */
export default async function Etiquetas({ searchParams }: PageProps<"/etiquetas">) {
  const s = await obtenerSesion();
  if (!s) redirect("/login");
  if (s.equipo.estado !== "ok") redirect("/acceso");
  const { ids = "" } = (await searchParams) as Record<string, string>;
  const lista = ids.split(",").filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 120);
  const supabase = await crearClienteServidor();
  const { data } = lista.length
    ? await supabase.from("productos").select("id, codigo, nombre, kilataje, peso_gramos, precio").in("id", lista)
    : { data: [] };
  const piezas = await Promise.all((data ?? []).map(async (p) => ({ ...p, qr: await qrSvg(p.codigo, "#000") })));

  return (
    <div className="mx-auto max-w-[900px] bg-white p-6 text-black print:p-0">
      <style>{`@media print { body { background: #fff !important } [aria-hidden=true] { display: none } @page { margin: 8mm } }`}</style>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <h1 className="m-0 text-xl font-medium">Etiquetas QR · {piezas.length} piezas</h1>
        <BotonImprimir />
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {piezas.map((p) => (
          <div key={p.id} className="flex break-inside-avoid items-center gap-2 rounded-lg border border-black/20 p-2">
            <div className="w-16 flex-none" dangerouslySetInnerHTML={{ __html: p.qr }} />
            <div className="flex min-w-0 flex-col text-[10px] leading-tight">
              <span className="font-mono text-[11px] font-semibold">{p.codigo}</span>
              <span className="truncate">{p.nombre}</span>
              <span>{[p.kilataje, p.peso_gramos ? `${String(p.peso_gramos).replace(".", ",")} g` : null].filter(Boolean).join(" · ")}</span>
              <span className="font-semibold">{formatoCOP(p.precio)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
