import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { cookies } from "next/headers";
import { Fondo } from "@/components/fondo";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], weight: ["300", "400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: NOMBRE_PLATAFORMA, template: `%s · ${NOMBRE_PLATAFORMA}` },
  description: "Sistema POS para joyerías",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#E2E5E3" },
    { media: "(prefers-color-scheme: dark)", color: "#191C1B" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const tema = (await cookies()).get("tema")?.value;
  return (
    <html lang="es" className={`${outfit.variable} ${tema === "oscuro" ? "dark" : ""} antialiased`}>
      <body>
        <Fondo />
        <div className="relative z-[1]">{children}</div>
      </body>
    </html>
  );
}
