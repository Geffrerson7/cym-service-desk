// Fotos de perfil. Solo el ADMIN_GENERAL las cambia: la de cada cuenta del
// personal (Configuración > Personal) y la suya (Configuración > Cuenta).
// Nadie más cambia su propia foto; DEMO es de solo lectura.

import type { Role } from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { validateAvatarImage } from "@/lib/image-validation";
import { findStaffMember } from "@/repositories/staff-repository";
import { replaceAvatarPublicId } from "@/repositories/user-repository";
import type { SessionUser } from "@/services/auth";
import { checkGlobalSettingsMutation } from "@/services/authorization";
import { deleteImage, isMediaConfigured, uploadImage } from "@/services/media";

export const MEDIA_UNAVAILABLE =
  "La subida de fotos no está disponible en este momento.";
export const ACCOUNT_NOT_FOUND = "La cuenta no existe.";
const AVATAR_FOLDER = "cym/avatars";

function isStaffRole(role: Role): boolean {
  return role === "ADMIN_SUCURSAL" || role === "TECNICO";
}

/**
 * null si el usuario puede cambiar la foto de esa cuenta: solo el
 * ADMIN_GENERAL, para sí mismo o para una cuenta del personal.
 */
async function checkAvatarTarget(
  user: SessionUser,
  targetId: string,
): Promise<string | null> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return denied;
  if (targetId === user.id) return null;
  const member = await findStaffMember(targetId);
  if (!member || !isStaffRole(member.role)) return ACCOUNT_NOT_FOUND;
  return null;
}

export async function updateUserAvatar(
  user: SessionUser,
  targetId: string,
  bytes: Uint8Array,
): Promise<ActionResult<null>> {
  const denied = await checkAvatarTarget(user, targetId);
  if (denied) return fail(denied);

  const image = validateAvatarImage(bytes);
  if (!image.ok) return fail(image.error);
  if (!isMediaConfigured()) return fail(MEDIA_UNAVAILABLE);

  const publicId = await uploadImage(bytes, AVATAR_FOLDER);
  const previous = await replaceAvatarPublicId(targetId, publicId);
  await deletePrevious(previous, user.id);
  return ok(null);
}

export async function removeUserAvatar(
  user: SessionUser,
  targetId: string,
): Promise<ActionResult<null>> {
  const denied = await checkAvatarTarget(user, targetId);
  if (denied) return fail(denied);

  const previous = await replaceAvatarPublicId(targetId, null);
  await deletePrevious(previous, user.id);
  return ok(null);
}

/** Borrar la foto anterior no debe deshacer el cambio: si falla, solo se registra. */
async function deletePrevious(publicId: string | null, userId: string) {
  if (!publicId) return;
  try {
    await deleteImage(publicId);
  } catch (error) {
    console.error(
      `[profile] no se pudo borrar la foto anterior (usuario ${userId}):`,
      error instanceof Error ? error.name : "desconocido",
    );
  }
}
