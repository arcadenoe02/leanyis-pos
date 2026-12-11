"use client";

export function BotonImprimir({ texto = "Imprimir" }: { texto?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="h-10 rounded-full border-0 bg-[#1F5C58] px-5 text-sm font-medium text-white print:hidden">
      {texto}
    </button>
  );
}
