import { isUniqueViolation } from "@/db/errors";
import { prisma } from "@/db/prisma";

/** Datos mínimos para decidir si una cuenta puede iniciar sesión. */
export function findUserAuthStatusByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: { id: true, isActive: true, role: true },
  });
}

/** Usuario del personal con su sucursal, para la sesión. */
export function findStaffUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      branchId: true,
      avatarPublicId: true,
      branch: { select: { name: true } },
    },
  });
}

/**
 * Cambia la foto de perfil (o la quita con null) y devuelve el public_id anterior,
 * para que el servicio lo borre de Cloudinary.
 */
export async function replaceAvatarPublicId(
  userId: string,
  publicId: string | null,
): Promise<string | null> {
  const [previous] = await prisma.$transaction([
    prisma.user.findUnique({
      where: { id: userId },
      select: { avatarPublicId: true },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { avatarPublicId: publicId },
    }),
  ]);
  return previous?.avatarPublicId ?? null;
}

export async function isUserActive(id: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { isActive: true },
  });
  return user?.isActive ?? false;
}

/** Nombre y correo de una cuenta. null si el correo ya lo usa otra cuenta. */
export async function updateUserProfile(
  id: string,
  data: { name: string; email: string },
) {
  try {
    return await prisma.user.update({
      where: { id },
      data: { name: data.name, email: data.email },
      select: { id: true },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}
