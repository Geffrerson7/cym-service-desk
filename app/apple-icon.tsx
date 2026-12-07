import { ImageResponse } from "next/og";
import { connection } from "next/server";

import { AppIconImage } from "@/components/brand/app-icon-image";
import { getBrandIconOrDefault } from "@/services/brand";

/*
 * Ícono para la pantalla de inicio del iPhone o iPad (apple-touch-icon, HU-35):
 * el ícono propio o el isotipo "Señal", siempre sobre fondo grafito sólido
 * porque iOS no acepta transparencia y redondea las esquinas por su cuenta.
 * Se genera en cada petición (connection(): el build no consulta la base).
 */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  await connection();
  const customIcon = await getBrandIconOrDefault(size.width);
  return new ImageResponse(
    <AppIconImage size={size.width} customIcon={customIcon} shape="solid" />,
    { ...size, headers: { "Cache-Control": "no-cache" } },
  );
}
