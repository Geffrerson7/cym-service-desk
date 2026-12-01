// Prisma 7 no carga .env por sí solo: este import debe ir primero.
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Conexión directa (sin pooler) para la CLI y las migraciones.
    url: env("DATABASE_URL_UNPOOLED"),
  },
});
