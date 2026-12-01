// Solo en el navegador. Reduce una foto antes de enviarla al servidor:
// así 5 fotos de 5 MB caben en una petición (Vercel acepta hasta 4.5 MB por
// petición) y se descartan los metadatos EXIF (por ejemplo, la ubicación GPS).
// El servidor vuelve a validar el tipo por los bytes y el tamaño.

/** Lado mayor de la foto enviada (suficiente para ver detalles de rayaduras). */
const MAX_SIDE = 1920;
const JPEG_QUALITY = 0.85;

export async function shrinkPhoto(file: File): Promise<File> {
  try {
    // Respeta la orientación EXIF (fotos de celular giradas).
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    // Fondo blanco para PNG o WebP con transparencia (JPEG no la admite).
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, "") || "foto";
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } catch {
    // Si el navegador no puede procesarla, se envía tal cual.
    return file;
  }
}
