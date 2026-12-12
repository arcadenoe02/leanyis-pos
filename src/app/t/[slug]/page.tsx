import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonAgregar } from "@/components/tienda/carrito";
import { FotoPieza } from "@/components/tienda/foto-pieza";
import { MATERIALES, type Material } from "@/lib/formato";
import { cargarTienda, detallePieza, piezasDeTienda } from "@/lib/tienda";

const cop = (v: number) => "$" + Math.round(v).toLocaleString("es-CO");

export default async function Catalogo({ params, searchParams }: PageProps<"/t/[slug]">) {
  const { slug } = await params;
  const { m, q = "" } = (await searchParams) as Record<string, string>;
  const t = await cargarTienda(slug);
  if (!t) notFound();
  const todas = await piezasDeTienda(t.id);
  const materiales = [...new Set(todas.map((p) => p.material))] as Material[];
  const texto = q.trim().toLowerCase();
  const piezas = todas.filter((p) => (!m || p.material === m) && (!texto || `${p.nombre} ${p.tipo ?? ""} ${p.piedra ?? ""}`.toLowerCase().includes(texto)));
  const enlace = (mat?: string) => `/t/${slug}${mat ? `?m=${mat}` : ""}`;

  return (
    <div className="flex flex-col gap-7">
      <section className="inv animate-bi relative flex flex-col gap-3 overflow-hidden rounded-[32px] px-[clamp(20px,4vw,48px)] py-[clamp(28px,5vw,56px)]">
        <span className="text-xs uppercase tracking-[0.2em] text-inv-muted">Catálogo en línea</span>
        <h1 className="m-0 max-w-[720px] text-[clamp(30px,5vw,54px)] font-light leading-[1.05] tracking-[-0.02em]">
          {t.mensaje ?? <>Joyas que se quedan <span className="texto-oro">para siempre</span></>}
        </h1>
        <p className="m-0 max-w-[560px] text-sm text-inv-muted">Elige tus piezas, envía el pedido y te asesoramos por WhatsApp para el pago y la entrega.</p>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={enlace()} className={`inline-flex h-9 items-center rounded-full border px-4 text-sm no-underline ${!m ? "border-teal bg-teal text-white" : "border-ghost-border text-text"}`}>Todo</Link>
        {materiales.map((mat) => (
          <Link key={mat} href={enlace(mat)} className={`inline-flex h-9 items-center rounded-full border px-4 text-sm no-underline ${m === mat ? "border-teal bg-teal text-white" : "border-ghost-border text-text"}`}>{MATERIALES[mat]}</Link>
        ))}
        <form action={`/t/${slug}`} className="w-full sm:ml-auto sm:w-auto">
          {m && <input type="hidden" name="m" value={m} />}
          <input name="q" defaultValue={q} placeholder="Buscar anillo, cadena, esmeralda…" aria-label="Buscar en el catálogo"
            className="h-10 w-full rounded-full sm:w-[320px] border border-borde bg-input px-4 text-sm text-text outline-none focus:border-teal" />
        </form>
      </div>

      <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
        {piezas.map((p, i) => (
          <article key={p.id} className="animate-bi group flex flex-col overflow-hidden rounded-[28px] border border-borde bg-card shadow-suave" style={{ animationDelay: `${Math.min(i, 12) * 0.04}s` }}>
            <Link href={`/t/${slug}/${p.codigo.toLowerCase()}`} className="relative block aspect-square overflow-hidden text-text no-underline">
              <FotoPieza src={p.fotos[0]} alt={p.nombre} className="transition-transform duration-500 group-hover:scale-[1.04]" />
              {p.disponible <= 0 && <span className="absolute left-3 top-3 rounded-full bg-surface/90 px-3 py-1 text-xs">Agotada</span>}
            </Link>
            <div className="flex flex-1 flex-col gap-1.5 p-4">
              <Link href={`/t/${slug}/${p.codigo.toLowerCase()}`} className="text-[15px] font-medium text-text no-underline">{p.nombre}</Link>
              <span className="text-xs text-muted">{detallePieza(p)}</span>
              <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                {t.mostrarPrecios ? <span className="texto-oro text-lg font-medium">{cop(p.precio)}</span> : <span className="text-sm text-muted">Precio por WhatsApp</span>}
                <BotonAgregar className="h-9 px-4 text-xs" pieza={{ id: p.id, codigo: p.codigo, nombre: p.nombre, precio: p.precio, foto: p.fotos[0] ?? null, disponible: p.disponible }} />
              </div>
            </div>
          </article>
        ))}
      </div>
      {piezas.length === 0 && <p className="py-12 text-center text-muted">No encontramos piezas con ese filtro.</p>}
    </div>
  );
}
