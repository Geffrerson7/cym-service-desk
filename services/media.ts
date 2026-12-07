// Imágenes en Cloudinary: subida firmada desde el servidor, entrega
// "authenticated" y URLs firmadas generadas aquí. En la base solo se guarda el public_id.

import { getCloudinary, isCloudinaryConfigured } from "@/lib/cloudinary";

export function isMediaConfigured(): boolean {
  return isCloudinaryConfigured();
}

/** Sube una imagen (ya validada) y devuelve su public_id. */
export function uploadImage(
  bytes: Uint8Array,
  folder: string,
): Promise<string> {
  const cloudinary = getCloudinary();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        type: "authenticated",
        resource_type: "image",
        unique_filename: true,
        overwrite: false,
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error("Cloudinary no devolvió resultado."));
          return;
        }
        resolve(result.public_id);
      },
    );
    stream.end(Buffer.from(bytes));
  });
}

/** Borra una imagen e invalida su caché en la CDN. */
export async function deleteImage(publicId: string): Promise<void> {
  await getCloudinary().uploader.destroy(publicId, {
    type: "authenticated",
    resource_type: "image",
    invalidate: true,
  });
}

/**
 * URL firmada de la foto de perfil, recortada al rostro. La firma cubre la
 * transformación, así que no se puede pedir otra versión de la imagen.
 * Con el plan gratuito las URLs firmadas no vencen: no se guardan en la base.
 */
export function avatarUrl(publicId: string, size = 96): string {
  return getCloudinary().url(publicId, {
    type: "authenticated",
    sign_url: true,
    secure: true,
    transformation: [
      { width: size, height: size, crop: "fill", gravity: "face" },
      { fetch_format: "auto", quality: "auto" },
    ],
  });
}

/**
 * URL firmada del logo de la empresa (HU-34), sin recortar: hasta 160 px de
 * alto (el doble de lo que se muestra, para pantallas de alta densidad).
 * Conserva la transparencia del PNG o WebP original.
 */
export function logoUrl(publicId: string): string {
  return getCloudinary().url(publicId, {
    type: "authenticated",
    sign_url: true,
    secure: true,
    transformation: [
      { width: 960, height: 160, crop: "limit" },
      { fetch_format: "auto", quality: "auto" },
    ],
  });
}

/**
 * URL firmada del ícono de la empresa (HU-35) convertido a PNG cuadrado del
 * tamaño pedido. Conserva la transparencia; el fondo lo pone quien lo usa.
 */
export function iconPngUrl(publicId: string, size: number): string {
  return getCloudinary().url(publicId, {
    type: "authenticated",
    sign_url: true,
    secure: true,
    format: "png",
    transformation: [{ width: size, height: size, crop: "fill" }],
  });
}

/**
 * URL firmada de una foto de evidencia: miniatura cuadrada o versión ampliada
 * (hasta 1600 px, sin recortar). Solo para el personal: el cliente nunca las ve.
 */
export function evidenceUrl(
  publicId: string,
  variant: "thumb" | "full",
): string {
  return getCloudinary().url(publicId, {
    type: "authenticated",
    sign_url: true,
    secure: true,
    transformation: [
      variant === "thumb"
        ? { width: 240, height: 240, crop: "fill" }
        : { width: 1600, height: 1600, crop: "limit" },
      { fetch_format: "auto", quality: "auto" },
    ],
  });
}
