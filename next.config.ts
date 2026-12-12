import type { NextConfig } from "next";

// Dominios desde donde se aceptan formularios (server actions). Detrás del proxy de
// Firebase App Hosting el host interno puede no coincidir con el dominio público.
const dominioApp = (() => {
  try { return new URL((process.env.NEXT_PUBLIC_APP_URL ?? "").trim()).host; } catch { return null; }
})();
const origenesPermitidos = [...new Set(["leanyis-pos--leanyis.us-east4.hosted.app", dominioApp].filter((d): d is string => Boolean(d)))];

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { allowedOrigins: origenesPermitidos, bodySizeLimit: "4mb" }, // fotos de piezas (ya reducidas en el navegador)
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
