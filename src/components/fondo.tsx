/** Manchas difuminadas del fondo, como en el prototipo v2. */
export function Fondo() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute left-[3%] top-[-5%] h-[110%] w-[7%] rounded-[40px] blur-[38px]" style={{ background: "var(--blob-a)" }} />
      <div className="absolute left-[58%] top-[-10%] h-[70%] w-[5%] blur-[44px]" style={{ background: "var(--blob-a)" }} />
      <div className="absolute left-[22%] top-[8%] h-[46%] w-[34%] rounded-full blur-[60px]" style={{ background: "var(--blob-b)" }} />
      <div className="absolute right-[-6%] top-[20%] h-[60%] w-[30%] rounded-full blur-[70px]" style={{ background: "var(--blob-c)" }} />
      <div className="absolute bottom-[-12%] left-[10%] h-[30%] w-[70%] rounded-full blur-[70px]" style={{ background: "var(--blob-c)" }} />
      <div
        className="absolute left-1/2 top-[-280px] h-[900px] w-[1200px] max-w-[170vw] -translate-x-1/2"
        style={{ background: "radial-gradient(ellipse 45% 55% at 50% 30%, var(--halo), transparent 70%)" }}
      />
    </div>
  );
}
