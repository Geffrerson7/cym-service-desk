import { Prisma } from "@/generated/prisma/client";

/** Violación de una restricción única (código P2002 de Prisma). */
export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}
