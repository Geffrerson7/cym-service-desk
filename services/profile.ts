// Foto de perfil del propio usuario. Cada persona solo cambia la suya;
// la cuenta DEMO es de solo lectura.

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { validateAvatarImage } from "@/lib/image-validation";
import { replaceAvatarPublicId } from "@/repositories/user-repository";
import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY } from "@/services/authorization";
import { deleteImage, isMediaConfigured, uploadImage } from "@/services/media";

export const MEDIA_UNAVAILABLE =
  "La subida de fotos no está disponible en este momento.";
const AVATAR_FOLDER = "cym/avatars";

export async function updateAvatar(
  user: SessionUser,
  bytes: Uint8Array,
): Promise<ActionResult<null>> {
  if (user.role === "DEMO") return fail(DEMO_READ_ONLY);

  const image = validateAvatarImage(bytes);
  if (!image.ok) return fail(image.error);
  if (!isMediaConfigured()) return fail(MEDIA_UNAVAILABLE);

  const publicId = await uploadImage(bytes, AVATAR_FOLDER);
  const previous = await replaceAvatarPublicId(user.id, publicId);
  await deletePrevious(previous, user.id);
  return ok(null);
}

export async function removeAvatar(
  user: SessionUser,
): Promise<ActionResult<null>> {
  if (user.role === "DEMO") return fail(DEMO_READ_ONLY);

  const previous = await replaceAvatarPublicId(user.id, null);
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
