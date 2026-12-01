"use client";

import { useCallback, useState } from "react";
import type { z } from "zod";

import { type FieldErrors, validateFields } from "@/lib/validation";

/**
 * Validación en el navegador con el mismo esquema Zod del servidor.
 * - `isValid`: para deshabilitar el botón de envío mientras falte algo.
 * - `errorFor(campo)`: el error se muestra cuando la persona ya pasó por el campo
 *   (al salir de él), o el error que devolvió el servidor para ese campo.
 * El servidor vuelve a validar siempre; esto solo mejora la experiencia.
 */
export function useFormValidation(
  schema: z.ZodType,
  values: unknown,
  serverErrors?: FieldErrors,
) {
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const { isValid, errors } = validateFields(schema, values);

  const touch = useCallback((field: string) => {
    setTouched((current) =>
      current.has(field) ? current : new Set(current).add(field),
    );
  }, []);

  function errorFor(field: string): string | undefined {
    return (
      (touched.has(field) ? errors[field] : undefined) ?? serverErrors?.[field]
    );
  }

  return { isValid, errorFor, touch };
}
