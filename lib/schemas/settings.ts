import { z } from "zod";

import { amountSchema } from "@/lib/schemas/common";

export const INVALID_DAYS = "Ingresa un número entero de días.";
export const MIN_WARRANTY_DAYS =
  "La garantía de servicio es de al menos 1 día.";
/** Tope técnico (10 años) para que el cálculo de fechas no se desborde. */
export const MAX_SERVICE_WARRANTY_DAYS = 3650;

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

/**
 * Interruptor "Mostrar el nombre junto al logo" (HU-34, criterio 4). El
 * formulario envía "true" o "false" en un campo oculto.
 */
export const showBrandNameSchema = z.object({
  showBrandName: z
    .enum(["true", "false"], { error: "Valor no válido." })
    .transform((value) => value === "true"),
});
