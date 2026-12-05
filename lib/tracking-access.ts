// Acceso a la consulta de seguimiento (HU-20): después de escribir el DNI o
// RUC del titular, el navegador guarda una cookie firmada que vale solo para
// ese enlace y vence sola. Funciones puras (el secreto lo pasa el servicio).

import { createHmac, timingSafeEqual } from "node:crypto";

export const TRACKING_ACCESS_COOKIE = "cym_tracking";
/** Horas que dura el acceso antes de volver a pedir el documento. */
export const TRACKING_ACCESS_SECONDS = 12 * 60 * 60;

/** Forma del token de seguimiento: 32 bytes en base64url (43 caracteres). */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isTrackingTokenFormat(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

function sign(token: string, expiresAt: number, secret: string): string {
  return createHmac("sha256", secret)
    .update(`tracking-access:${token}:${expiresAt}`)
    .digest("base64url");
}

/** Valor de la cookie: "<vence en ms>.<firma>". */
export function createTrackingAccess(
  token: string,
  secret: string,
  now: number = Date.now(),
): string {
  const expiresAt = now + TRACKING_ACCESS_SECONDS * 1000;
  return `${expiresAt}.${sign(token, expiresAt, secret)}`;
}

/** true si la cookie es de este token, la firma es nuestra y no venció. */
export function verifyTrackingAccess(
  value: string | undefined,
  token: string,
  secret: string,
  now: number = Date.now(),
): boolean {
  if (!value) return false;
  const [rawExpiresAt, signature, ...rest] = value.split(".");
  if (!rawExpiresAt || !signature || rest.length > 0) return false;
  if (!/^\d+$/.test(rawExpiresAt)) return false;
  const expiresAt = Number(rawExpiresAt);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return false;

  const expected = Buffer.from(sign(token, expiresAt, secret));
  const received = Buffer.from(signature);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}
