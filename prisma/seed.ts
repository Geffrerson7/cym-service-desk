// Seed idempotente: única forma de arrancar el sistema.
// Crea el primer ADMIN_GENERAL, la configuración global (tarifas) y los tipos de equipo.
// Ejecutar con: pnpm prisma db seed
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";

import { PrismaClient } from "../generated/prisma/client";
import { createCredentialUser, upsertEquipmentTypes } from "./seed-base";

const envSchema = z.object({
  DATABASE_URL_UNPOOLED: z.string().min(1, {
    error: "Falta DATABASE_URL_UNPOOLED.",
  }),
  SEED_ADMIN_EMAIL: z.email({
    error: "SEED_ADMIN_EMAIL no es un correo válido.",
  }),
  SEED_ADMIN_PASSWORD: z.string().min(8, {
    error: "SEED_ADMIN_PASSWORD debe tener al menos 8 caracteres.",
  }),
});

/** Valores iniciales; el ADMIN_GENERAL los ajusta en Configuración > Tarifas (HU-25). */
const DEFAULT_SETTINGS = {
  minDiagnosisFee: "0.00",
  managementFee: "0.00",
  serviceWarrantyDays: 60,
} as const;

async function main(): Promise<void> {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const messages = parsed.error.issues.map((issue) => `- ${issue.message}`);
    throw new Error(`Variables de entorno inválidas:\n${messages.join("\n")}`);
  }
  const env = parsed.data;

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL_UNPOOLED }),
  });

  try {
    // Configuración global: se crea una sola vez y nunca se sobrescribe.
    await prisma.settings.upsert({
      where: { id: 1 },
      create: { id: 1, ...DEFAULT_SETTINGS },
      update: {},
    });

    await upsertEquipmentTypes(prisma);

    const email = env.SEED_ADMIN_EMAIL.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      console.log(
        `El administrador general ${email} ya existe; no se modifica.`,
      );
    } else {
      await createCredentialUser(prisma, {
        name: "Administrador general",
        email,
        password: env.SEED_ADMIN_PASSWORD,
        role: "ADMIN_GENERAL",
      });
      console.log(`Administrador general creado: ${email}`);
    }

    console.log("Seed completado.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
