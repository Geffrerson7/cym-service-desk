import type { z } from "zod";

import { type FieldErrors, fieldErrorsFromZod } from "@/lib/validation";

export type { FieldErrors };

/**
 * Resultado de toda Server Action y de los servicios que la respaldan.
 * `error` va en español, listo para mostrarse al usuario.
 * Nunca incluye mensajes internos, stack traces ni errores de Prisma.
 */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(
  error: string,
  fieldErrors?: FieldErrors,
): ActionResult<T> {
  return fieldErrors ? { ok: false, error, fieldErrors } : { ok: false, error };
}

export const UNEXPECTED_ERROR =
  "Ocurrió un error inesperado. Inténtalo de nuevo.";
export const SESSION_EXPIRED = "Tu sesión expiró. Vuelve a iniciar sesión.";
export const INVALID_FORM = "Revisa los campos marcados.";
/** Límite de intentos superado (inicio de sesión y consulta de seguimiento). */
export const TOO_MANY_ATTEMPTS =
  "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";

/** Convierte un error de Zod en un resultado con el primer mensaje de cada campo. */
export function failFromZod<T = never>(error: z.ZodError): ActionResult<T> {
  return fail(INVALID_FORM, fieldErrorsFromZod(error));
}
