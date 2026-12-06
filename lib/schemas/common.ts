import { z } from "zod";

import { MAX_DECIMAL_CENTS, parseMoneyToCents } from "@/lib/money";

/** Texto obligatorio, sin espacios sobrantes. */
export function requiredText(message: string, max: number) {
  return z
    .string({ error: message })
    .trim()
    .min(1, { error: message })
    .max(max, { error: `Máximo ${max} caracteres.` });
}

/**
 * WhatsApp: celular peruano de 9 dígitos que empieza con 9.
 * Acepta espacios, guiones y el prefijo +51; se guarda solo con los 9 dígitos.
 */
export const whatsappSchema = z
  .string({ error: "Ingresa el número de WhatsApp." })
  .transform((value) => {
    const digits = value.replace(/[\s()-]/g, "").replace(/^\+/, "");
    return digits.length === 11 && digits.startsWith("51")
      ? digits.slice(2)
      : digits;
  })
  .pipe(
    z.string().regex(/^9\d{8}$/, {
      error: "Ingresa un celular de 9 dígitos que empiece con 9.",
    }),
  );

export const NEGATIVE_AMOUNT = "El monto no puede ser negativo.";
export const INVALID_AMOUNT =
  "Ingresa un monto válido, con hasta 2 decimales (por ejemplo, 35.50).";
export const AMOUNT_TOO_HIGH = "El monto es demasiado alto.";

/** Monto en soles escrito en el formulario ("35", "35.5", "35.50") → céntimos. */
export function amountSchema(emptyMessage: string) {
  return z
    .string({ error: emptyMessage })
    .trim()
    .min(1, { error: emptyMessage })
    .transform((value, context) => {
      if (value.startsWith("-")) {
        context.addIssue({ code: "custom", message: NEGATIVE_AMOUNT });
        return z.NEVER;
      }
      const cents = parseMoneyToCents(value);
      if (cents === null) {
        context.addIssue({ code: "custom", message: INVALID_AMOUNT });
        return z.NEVER;
      }
      if (cents > MAX_DECIMAL_CENTS) {
        context.addIssue({ code: "custom", message: AMOUNT_TOO_HIGH });
        return z.NEVER;
      }
      return cents;
    });
}
