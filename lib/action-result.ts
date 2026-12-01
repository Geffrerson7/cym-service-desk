/**
 * Resultado de toda Server Action y de los servicios que la respaldan.
 * `error` va en español, listo para mostrarse al usuario.
 * Nunca incluye mensajes internos, stack traces ni errores de Prisma.
 */
export type ActionResult<T> =
  { ok: true; data: T } | { ok: false; error: string };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(error: string): ActionResult<T> {
  return { ok: false, error };
}

export const UNEXPECTED_ERROR =
  "Ocurrió un error inesperado. Inténtalo de nuevo.";
