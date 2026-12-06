import type { z } from "zod";

/** Mensaje de error por campo (en español). */
export type FieldErrors = Partial<Record<string, string>>;

/** Primer mensaje de cada campo de un error de Zod (los anidados van al campo principal). */
export function fieldErrorsFromZod(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    errors[field] ??= issue.message;
  }
  return errors;
}

/**
 * Primer mensaje de cada ruta completa ("items.0.options.1.price"), para
 * formularios con listas en los que cada fila muestra sus propios errores.
 */
export function fieldErrorsByPathFromZod(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path.length > 0 ? issue.path.join(".") : "form";
    errors[field] ??= issue.message;
  }
  return errors;
}

/**
 * Valida con el mismo esquema que usa el servidor. Sirve en el navegador para
 * habilitar el botón de envío y mostrar errores, sin duplicar reglas.
 */
export function validateFields(
  schema: z.ZodType,
  values: unknown,
): { isValid: boolean; errors: FieldErrors } {
  const result = schema.safeParse(values);
  return result.success
    ? { isValid: true, errors: {} }
    : { isValid: false, errors: fieldErrorsFromZod(result.error) };
}
