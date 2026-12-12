"use client";

import { useRef, type ReactNode } from "react";

/** Envuelve la foto principal: se inclina en 3D hacia el puntero, con un brillo que lo sigue. */
export function FotoInclinable({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const mover = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    ref.current.style.transform = `perspective(1100px) rotateX(${((0.5 - y) * 8).toFixed(1)}deg) rotateY(${((x - 0.5) * 10).toFixed(1)}deg)`;
    ref.current.style.setProperty("--gx", `${(x * 100).toFixed(0)}%`);
    ref.current.style.setProperty("--gy", `${(y * 100).toFixed(0)}%`);
  };
  const salir = () => { if (ref.current) ref.current.style.transform = ""; };
  return (
    <div ref={ref} onPointerMove={mover} onPointerLeave={salir}
      className={`relative transition-transform duration-300 ease-out after:pointer-events-none after:absolute after:inset-0 after:bg-[radial-gradient(circle_at_var(--gx,50%)_var(--gy,30%),rgba(255,255,255,.25),transparent_45%)] after:mix-blend-soft-light ${className}`}>
      {children}
    </div>
  );
}
