/** IP del cliente según las cabeceras del proxy (Vercel). Solo para el límite de intentos. */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

/**
 * Origen público de la app para armar enlaces absolutos (por ejemplo, el de
 * seguimiento). Usa BETTER_AUTH_URL (la URL oficial del despliegue) y, si no
 * está definida, las cabeceras de la petición.
 */
export function appOrigin(headers: Headers): string {
  const configured = process.env.BETTER_AUTH_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const host =
    headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    headers.get("host") ||
    "localhost:3000";
  const protocol =
    headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}
