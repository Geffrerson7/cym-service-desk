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

// ── Marca (HU-34): logo propio de la empresa ───────────────────

/** Solo PNG o WebP (admiten transparencia). SVG prohibido: puede contener scripts. */
export const BRAND_IMAGE_ACCEPT = "image/png,image/webp";
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_MIN_WIDTH = 400;
/** Requisito completo, para la ayuda y para cada mensaje de error. */
export const LOGO_REQUIREMENTS = `PNG o WebP, de hasta 2 MB y al menos ${LOGO_MIN_WIDTH} px de ancho.`;

export type ImageSize = { width: number; height: number };

function uint24LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] ?? 0) |
    ((bytes[offset + 1] ?? 0) << 8) |
    ((bytes[offset + 2] ?? 0) << 16)
  );
}

function uint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) * 0x1000000 +
      (((bytes[offset + 1] ?? 0) << 16) |
        ((bytes[offset + 2] ?? 0) << 8) |
        (bytes[offset + 3] ?? 0))) >>>
    0
  );
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

/**
 * Ancho y alto en píxeles leídos de la cabecera del archivo (PNG: bloque IHDR;
 * WebP: VP8, VP8L o VP8X). null si no es PNG ni WebP o la cabecera está dañada.
 */
export function readImageSize(bytes: Uint8Array): ImageSize | null {
  const type = detectImageType(bytes);
  if (type === "png") {
    // Firma (8) + largo (4) + "IHDR" (4) + ancho (4) + alto (4).
    if (bytes.byteLength < 24 || ascii(bytes, 12, 4) !== "IHDR") return null;
    return { width: uint32BE(bytes, 16), height: uint32BE(bytes, 20) };
  }
  if (type === "webp") {
    if (bytes.byteLength < 30) return null;
    const chunk = ascii(bytes, 12, 4);
    if (chunk === "VP8X") {
      // Lienzo: ancho - 1 y alto - 1 en 24 bits (little endian).
      return {
        width: uint24LE(bytes, 24) + 1,
        height: uint24LE(bytes, 27) + 1,
      };
    }
    if (chunk === "VP8 ") {
      // Con pérdida: código de inicio 9D 01 2A y luego 14 bits por lado.
      if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
        return null;
      }
      return {
        width: ((bytes[26] ?? 0) | ((bytes[27] ?? 0) << 8)) & 0x3fff,
        height: ((bytes[28] ?? 0) | ((bytes[29] ?? 0) << 8)) & 0x3fff,
      };
    }
    if (chunk === "VP8L") {
      // Sin pérdida: firma 0x2F y luego 14 bits por lado (ancho - 1, alto - 1).
      if (bytes[20] !== 0x2f) return null;
      const b1 = bytes[21] ?? 0;
      const b2 = bytes[22] ?? 0;
      const b3 = bytes[23] ?? 0;
      const b4 = bytes[24] ?? 0;
      return {
        width: 1 + (((b2 & 0x3f) << 8) | b1),
        height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6)),
      };
    }
  }
  return null;
}

/** Valida el logo: tipo real (PNG o WebP), peso y ancho mínimo. */
export function validateLogoImage(
  bytes: Uint8Array,
): { ok: true; size: ImageSize } | { ok: false; error: string } {
  const type = detectImageType(bytes);
  if (type !== "png" && type !== "webp") {
    return {
      ok: false,
      error: `El logo debe ser una imagen ${LOGO_REQUIREMENTS}`,
    };
  }
  if (bytes.byteLength > LOGO_MAX_BYTES) {
    return {
      ok: false,
      error: `El logo pesa más de 2 MB. Usa una imagen ${LOGO_REQUIREMENTS}`,
    };
  }
  const size = readImageSize(bytes);
  if (!size || size.width === 0 || size.height === 0) {
    return {
      ok: false,
      error: `No se pudo leer la imagen. Usa una imagen ${LOGO_REQUIREMENTS}`,
    };
  }
  if (size.width < LOGO_MIN_WIDTH) {
    return {
      ok: false,
      error: `El logo mide ${size.width} px de ancho. Usa una imagen ${LOGO_REQUIREMENTS}`,
    };
  }
  return { ok: true, size };
}

// ── Marca (HU-35): ícono de la pestaña y del celular ───────────

export const ICON_MAX_BYTES = 1024 * 1024;
export const ICON_MIN_SIZE = 512;
/** Requisito completo, para la ayuda y para cada mensaje de error. */
export const ICON_REQUIREMENTS = `PNG o WebP cuadrada, de al menos ${ICON_MIN_SIZE} × ${ICON_MIN_SIZE} px y hasta 1 MB.`;

/** Valida el ícono: tipo real (PNG o WebP), peso, que sea cuadrado y su tamaño mínimo. */
export function validateIconImage(
  bytes: Uint8Array,
): { ok: true; size: ImageSize } | { ok: false; error: string } {
  const type = detectImageType(bytes);
  if (type !== "png" && type !== "webp") {
    return {
      ok: false,
      error: `El ícono debe ser una imagen ${ICON_REQUIREMENTS}`,
    };
  }
  if (bytes.byteLength > ICON_MAX_BYTES) {
    return {
      ok: false,
      error: `El ícono pesa más de 1 MB. Usa una imagen ${ICON_REQUIREMENTS}`,
    };
  }
  const size = readImageSize(bytes);
  if (!size || size.width === 0 || size.height === 0) {
    return {
      ok: false,
      error: `No se pudo leer la imagen. Usa una imagen ${ICON_REQUIREMENTS}`,
    };
  }
  if (size.width !== size.height) {
    return {
      ok: false,
      error: `El ícono mide ${size.width} × ${size.height} px y no es cuadrado. Usa una imagen ${ICON_REQUIREMENTS}`,
    };
  }
  if (size.width < ICON_MIN_SIZE) {
    return {
      ok: false,
      error: `El ícono mide ${size.width} × ${size.height} px. Usa una imagen ${ICON_REQUIREMENTS}`,
    };
  }
  return { ok: true, size };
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
