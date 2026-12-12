import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonAgregar, BotonDeseo } from "@/components/tienda/carrito";
import { FotoPieza } from "@/components/tienda/foto-pieza";
import { Salon3D } from "@/components/tienda/salon-3d";
import { MATERIALES, type Material } from "@/lib/formato";
import { agruparPorEstante, cargarTienda, detallePieza, piezasDeTienda } from "@/lib/tienda";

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
  const enlace = (mat?: string) => `/t/${slug}${mat ? `?m=${mat}` : ""}#catalogo`;
  const estantes = agruparPorEstante(todas).map(({ estante, piezas: ps }) => ({
    slug: estante.slug, nombre: estante.nombre, frase: estante.frase, cantidad: ps.length,
    piezas: [...ps].sort((a, b) => Number(b.fotos.length > 0) - Number(a.fotos.length > 0) || b.precio - a.precio).slice(0, 3).map((p) => ({ foto: p.fotos[0] ?? null, nombre: p.nombre })),
  }));

  return (
    <div className="flex flex-col gap-7">
      <section className="inv animate-bi relative flex flex-col gap-3 overflow-hidden rounded-[32px] px-[clamp(20px,4vw,48px)] py-[clamp(28px,5vw,56px)]">
        <span className="text-xs uppercase tracking-[0.2em] text-inv-muted">Tienda en línea</span>
        <h1 className="m-0 max-w-[720px] text-[clamp(30px,5vw,54px)] font-light leading-[1.05] tracking-[-0.02em]">
          {t.mensaje ?? <>Joyas que se quedan para siempre</>}
        </h1>
        <p className="m-0 max-w-[560px] text-sm text-inv-muted">
          {t.pagoEnLinea && t.mostrarPrecios ? "Recorre las vitrinas, elige tu joya y págala en línea con total seguridad." : "Recorre las vitrinas, elige tus piezas y te asesoramos por WhatsApp para el pago y la entrega."}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <a href="#salon" className="bg-teal inline-flex h-11 items-center rounded-full px-5 text-sm font-medium text-white no-underline">Entrar al salón</a>
          <Link href={`/t/${slug}/tu-diseno`} className="inline-flex h-11 items-center rounded-full border border-inv-muted px-5 text-sm text-inv-text no-underline">Diseña tu joya</Link>
        </div>
      </section>

      {estantes.length > 0 && <div id="salon" className="scroll-mt-24"><Salon3D tienda={slug} estantes={estantes} /></div>}

      <section className="grid items-center gap-5 rounded-[32px] border border-borde bg-card p-[clamp(20px,3vw,36px)] shadow-suave md:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-2">
          <span className="text-xs uppercase tracking-[0.2em] text-muted">Tu diseño</span>
          <h2 className="m-0 text-[clamp(24px,3vw,34px)] font-light leading-tight tracking-[-0.01em]">¿La joya que imaginas no está en la vitrina?</h2>
          <p className="m-0 text-sm text-muted">Sube una foto, un boceto o una idea. Nuestro taller la convierte en una pieza única y te enviamos la propuesta por WhatsApp.</p>
        </div>
        <ol className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
          {["Cuéntanos tu idea y sube imágenes", "Te enviamos diseño y cotización", "La fabricamos a tu medida"].map((x, i) => (
            <li key={x} className="flex items-center gap-3"><span className="flex size-7 flex-none items-center justify-center rounded-full bg-teal-soft text-xs text-teal-ink">{i + 1}</span>{x}</li>
          ))}
          <li className="pt-2"><Link href={`/t/${slug}/tu-diseno`} className="bg-teal inline-flex h-11 items-center rounded-full px-5 text-sm font-medium text-white no-underline">Empezar mi diseño</Link></li>
        </ol>
      </section>

      <div id="catalogo" className="flex scroll-mt-24 items-end justify-between gap-3">
        <h2 className="m-0 text-[clamp(22px,2.6vw,30px)] font-light tracking-[-0.01em]">Todo el catálogo</h2>
        <span className="text-sm text-muted">{todas.length} piezas</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={enlace()} className={`inline-flex h-9 items-center rounded-full border px-4 text-sm no-underline ${!m ? "border-teal bg-teal text-white" : "border-ghost-border text-text"}`}>Todo</Link>
        {materiales.map((mat) => (
          <Link key={mat} href={enlace(mat)} className={`inline-flex h-9 items-center rounded-full border px-4 text-sm no-underline ${m === mat ? "border-teal bg-teal text-white" : "border-ghost-border text-text"}`}>{MATERIALES[mat]}</Link>
        ))}
        <form action={`/t/${slug}#catalogo`} className="w-full sm:ml-auto sm:w-auto">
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
                {t.mostrarPrecios ? <span className="text-lg font-medium">{cop(p.precio)}</span> : <span className="text-sm text-muted">Precio por WhatsApp</span>}
                <span className="flex items-center gap-1.5">
                  <BotonDeseo className="size-9" pieza={{ id: p.id, codigo: p.codigo, nombre: p.nombre, precio: p.precio, foto: p.fotos[0] ?? null }} />
                  <BotonAgregar className="h-9 px-4 text-xs" pieza={{ id: p.id, codigo: p.codigo, nombre: p.nombre, precio: p.precio, foto: p.fotos[0] ?? null, disponible: p.disponible }} />
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
      {piezas.length === 0 && <p className="py-12 text-center text-muted">No encontramos piezas con ese filtro.</p>}
    </div>
  );
}
