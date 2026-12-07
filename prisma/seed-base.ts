// Piezas comunes de los seeds (prisma/seed.ts y prisma/seed-demo.ts).

import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";

import type { PrismaClient } from "../generated/prisma/client";
import type { Role } from "../generated/prisma/enums";

/** Lista estandarizada de tipos de equipo (HU-06). */
export const EQUIPMENT_TYPES = [
  "Computadora de escritorio",
  "Laptop",
  "Impresora",
  "Monitor",
  "Otro",
] as const;

export type EquipmentTypeName = (typeof EQUIPMENT_TYPES)[number];

/** Crea los tipos de equipo que falten y devuelve su id por nombre. */
export async function upsertEquipmentTypes(
  prisma: PrismaClient,
): Promise<Record<EquipmentTypeName, string>> {
  const ids = {} as Record<EquipmentTypeName, string>;
  for (const [index, name] of EQUIPMENT_TYPES.entries()) {
    const type = await prisma.equipmentType.upsert({
      where: { name },
      create: { name, sortOrder: index },
      update: {},
      select: { id: true },
    });
    ids[name] = type.id;
  }
  return ids;
}

/**
 * Crea una cuenta que inicia sesión con correo y contraseña: el usuario y su
 * cuenta "credential", la que Better Auth usa para email y contraseña.
 */
export async function createCredentialUser(
  prisma: PrismaClient,
  data: {
    name: string;
    email: string;
    password: string;
    role: Role;
    branchId?: string | null;
  },
): Promise<string> {
  const userId = randomUUID();
  const passwordHash = await hashPassword(data.password);
  await prisma.$transaction([
    prisma.user.create({
      data: {
        id: userId,
        name: data.name,
        email: data.email,
        emailVerified: true,
        role: data.role,
        branchId: data.branchId ?? null,
      },
    }),
    prisma.account.create({
      data: {
        id: randomUUID(),
        userId,
        accountId: userId,
        providerId: "credential",
        password: passwordHash,
      },
    }),
  ]);
  return userId;
}
