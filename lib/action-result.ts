import type { z } from "zod";

/** Errores por campo del formulario (en español), para mostrarlos debajo de cada input. */
export type FieldErrors = Partial<Record<string, string>>;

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

/** Convierte un error de Zod en un resultado con el primer mensaje de cada campo. */
export function failFromZod<T = never>(error: z.ZodError): ActionResult<T> {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    fieldErrors[field] ??= issue.message;
  }
  return fail(INVALID_FORM, fieldErrors);
}
