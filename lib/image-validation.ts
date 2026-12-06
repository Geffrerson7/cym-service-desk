// Validación de imágenes subidas por el personal.
// El tipo se decide por los bytes iniciales del archivo (firma), nunca por la
// extensión ni por el Content-Type que envía el navegador. SVG prohibido.

export type ImageType = "jpeg" | "png" | "webp";

/** Tamaño máximo de la foto de perfil. */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** Tipos aceptados por el selector de archivos (solo ayuda al navegador). */
export const AVATAR_ACCEPT = "image/jpeg,image/png,image/webp";

/** Ayuda junto a la foto de perfil (la URL se recorta con gravity "face"). */
export const AVATAR_HINT =
  "JPG, PNG o WebP de hasta 2 MB. Se recorta en círculo, centrada en el rostro.";

/** Fotos de evidencia del equipo recibido (HU-07, criterio 5). */
export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
export const EVIDENCE_MAX_PHOTOS = 5;
export const EVIDENCE_ACCEPT = AVATAR_ACCEPT;

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/** Tipo real de la imagen según sus bytes iniciales; null si no es JPEG, PNG ni WebP. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "png";
  }
  // "RIFF" .... "WEBP"
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return "webp";
  }
  return null;
}

export function validateAvatarImage(
  bytes: Uint8Array,
): { ok: true; type: ImageType } | { ok: false; error: string } {
  if (bytes.byteLength > AVATAR_MAX_BYTES) {
    return { ok: false, error: "La foto no puede pesar más de 2 MB." };
  }
  const type = detectImageType(bytes);
  if (!type) {
    return {
      ok: false,
      error: "La foto debe ser una imagen JPG, PNG o WebP.",
    };
  }
  return { ok: true, type };
}

/** Valida las fotos de evidencia de una orden: cantidad, tamaño y tipo real. */
export function validateEvidencePhotos(
  photos: readonly Uint8Array[],
): { ok: true } | { ok: false; error: string } {
  if (photos.length > EVIDENCE_MAX_PHOTOS) {
    return {
      ok: false,
      error: `Puedes adjuntar hasta ${EVIDENCE_MAX_PHOTOS} fotos.`,
    };
  }
  for (const [index, bytes] of photos.entries()) {
    if (bytes.byteLength > EVIDENCE_MAX_BYTES) {
      return {
        ok: false,
        error: `La foto ${index + 1} pesa más de 5 MB.`,
      };
    }
    if (!detectImageType(bytes)) {
      return {
        ok: false,
        error: `La foto ${index + 1} debe ser una imagen JPG, PNG o WebP.`,
      };
    }
  }
  return { ok: true };
}
