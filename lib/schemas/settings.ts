import { z } from "zod";

import { MAX_DECIMAL_CENTS, parseMoneyToCents } from "@/lib/money";

export const NEGATIVE_AMOUNT = "El monto no puede ser negativo.";
export const INVALID_AMOUNT =
  "Ingresa un monto válido, con hasta 2 decimales (por ejemplo, 35.50).";
export const AMOUNT_TOO_HIGH = "El monto es demasiado alto.";
export const INVALID_DAYS = "Ingresa un número entero de días.";
export const MIN_WARRANTY_DAYS =
  "La garantía de servicio es de al menos 1 día.";
/** Tope técnico (10 años) para que el cálculo de fechas no se desborde. */
export const MAX_SERVICE_WARRANTY_DAYS = 3650;

/** Monto en soles escrito en el formulario ("35", "35.5", "35.50") → céntimos. */
function amountSchema(emptyMessage: string) {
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

const warrantyDaysSchema = z
  .string({ error: "Ingresa los días de garantía de servicio." })
  .trim()
  .min(1, { error: "Ingresa los días de garantía de servicio." })
  .regex(/^-?\d+$/, { error: INVALID_DAYS })
  .transform(Number)
  .pipe(
    z
      .number()
      .int({ error: INVALID_DAYS })
      .min(1, { error: MIN_WARRANTY_DAYS })
      .max(MAX_SERVICE_WARRANTY_DAYS, {
        error: `Máximo ${MAX_SERVICE_WARRANTY_DAYS} días.`,
      }),
  );

/**
 * Tarifas globales (HU-25). El formulario envía textos; el resultado va en
 * céntimos enteros y días. Los nombres de los campos son los del formulario.
 */
export const tariffsSchema = z
  .object({
    minDiagnosisFee: amountSchema("Ingresa la tarifa mínima de diagnóstico."),
    managementFee: amountSchema("Ingresa el monto de gestión."),
    serviceWarrantyDays: warrantyDaysSchema,
  })
  .transform((values) => ({
    minDiagnosisFeeCents: values.minDiagnosisFee,
    managementFeeCents: values.managementFee,
    serviceWarrantyDays: values.serviceWarrantyDays,
  }));

export type TariffsInput = z.output<typeof tariffsSchema>;
export type TariffsFormValues = z.input<typeof tariffsSchema>;
