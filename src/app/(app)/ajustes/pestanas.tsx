"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function PestanasAjustes({ items }: { items: { etiqueta: string; href: string }[] }) {
  const ruta = usePathname();
  return (
    <nav aria-label="Ajustes" className="animate-bi ns flex gap-6 overflow-x-auto border-b border-line">
      {items.map((i) => {
        const a = ruta === i.href;
        return (
          <Link key={i.href} href={i.href} aria-current={a ? "page" : undefined}
            className={`whitespace-nowrap pb-3 no-underline ${a ? "border-b-[1.5px] border-text font-medium text-text" : "text-muted hover:text-text"}`}>
            {i.etiqueta}
          </Link>
        );
      })}
    </nav>
  );
}
