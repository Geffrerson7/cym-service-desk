import { prisma } from "@/db/prisma";

/** Datos mínimos para decidir si una cuenta puede iniciar sesión. */
export function findUserAuthStatusByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: { id: true, isActive: true },
  });
}

/** Usuario del personal con su sucursal, para la sesión. */
export function findStaffUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      role: true,
      isActive: true,
      branchId: true,
      branch: { select: { name: true } },
    },
  });
}

export async function isUserActive(id: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { isActive: true },
  });
  return user?.isActive ?? false;
}
