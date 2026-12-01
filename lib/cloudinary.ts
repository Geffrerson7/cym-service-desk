// Configuración base de Cloudinary. Solo se usa en el servidor (services/media.ts).
// Las credenciales vienen de variables de entorno y nunca llegan al navegador.

import { v2 as cloudinary } from "cloudinary";

let configured = false;

/** true si las tres variables CLOUDINARY_* están definidas. */
export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET,
  );
}

/** Cliente configurado. Lanza un error si faltan las credenciales. */
export function getCloudinary() {
  if (!configured) {
    if (!isCloudinaryConfigured()) {
      throw new Error("Faltan las variables de entorno de Cloudinary.");
    }
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}
