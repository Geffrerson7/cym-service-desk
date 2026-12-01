import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Por defecto es 1 MB. Una orden lleva hasta 5 fotos de hasta 5 MB
      // (lib/image-validation.ts). El navegador las reduce antes de enviarlas
      // (lib/client-image.ts), porque Vercel acepta hasta 4.5 MB por petición;
      // este límite cubre el peor caso (el navegador no pudo reducirlas).
      bodySizeLimit: "26mb",
    },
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
