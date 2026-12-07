import { ImageResponse } from "next/og";
import { connection } from "next/server";

import { AppIconImage } from "@/components/brand/app-icon-image";
import { getBrandIconOrDefault } from "@/services/brand";

/*
 * Ícono de la pestaña del navegador (HU-35): el ícono propio de la empresa o,
 * si no hay, el isotipo "Señal". Se genera en cada petición (connection(): el
 * build no consulta la base) a partir de la marca en caché ("brand"). Sin
 * caché en el navegador: una pestaña abierta lo actualiza al recargar.
 */
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default async function Icon() {
  await connection();
  const customIcon = await getBrandIconOrDefault(size.width);
  return new ImageResponse(
    <AppIconImage size={size.width} customIcon={customIcon} shape="rounded" />,
    { ...size, headers: { "Cache-Control": "no-cache" } },
  );
}
