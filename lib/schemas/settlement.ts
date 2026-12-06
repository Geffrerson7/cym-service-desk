import { z } from "zod";

import { amountSchema, requiredText } from "@/lib/schemas/common";

export const MAX_SETTLEMENT_LINES = 20;

export const WORK_DETAIL_REQUIRED = "Escribe el trabajo realizado.";
export const NOTHING_EXECUTED =
  "Marca al menos un servicio o repuesto ejecutado.";
export const SETTLEMENT_WITHOUT_LINES =
  "Agrega al menos un servicio o repuesto ejecutado.";
export const DISCARD_DESCRIPTION_REQUIRED = "Describe el trabajo de descarte.";
export const DISCARD_PRICE_NOT_POSITIVE =
  "El trabajo de descarte debe tener un precio mayor a S/ 0.";

const workDetail = requiredText(WORK_DETAIL_REQUIRED, 2000);

/** Servicio o repuesto ejecutado en un servicio directo (sin cotización). */
const executedLineSchema = z.object({
  type: z.enum(["SERVICE", "PART"], {
    error: "Elige si es un servicio o un repuesto.",
  }),
  description: requiredText("Describe el servicio o repuesto.", 200),
  // Criterio 4: ni vacío ni negativo (S/ 0 se acepta, por ejemplo una cortesía).
  price: amountSchema("Ingresa el precio."),
});

/**
 * "Trabajo terminado" con la liquidación (HU-31). El servidor decide el modo
 * según la orden: con cotización aprobada, el técnico marca qué opciones
 * aprobadas ejecutó (criterio 1); en un servicio directo, agrega cada servicio
 * o repuesto con su precio (criterio 2). En los dos casos, al menos uno.
 */
export const finishWorkSchema = z.discriminatedUnion(
  "mode",
  [
    z.object({
      mode: z.literal("QUOTE"),
      detail: workDetail,
      executedOptionIds: z
        .array(z.string().trim().min(1).max(64), { error: NOTHING_EXECUTED })
        .min(1, { error: NOTHING_EXECUTED })
        .max(MAX_SETTLEMENT_LINES, {
          error: `Máximo ${MAX_SETTLEMENT_LINES} líneas.`,
        }),
    }),
    z.object({
      mode: z.literal("DIRECT"),
      detail: workDetail,
      lines: z
        .array(executedLineSchema, { error: SETTLEMENT_WITHOUT_LINES })
        .min(1, { error: SETTLEMENT_WITHOUT_LINES })
        .max(MAX_SETTLEMENT_LINES, {
          error: `Máximo ${MAX_SETTLEMENT_LINES} líneas.`,
        }),
    }),
  ],
  { error: "Vuelve a abrir el formulario." },
);

export type FinishWorkValues = z.input<typeof finishWorkSchema>;
export type FinishWorkInput = z.output<typeof finishWorkSchema>;

/**
 * Trabajo de descarte (HU-31, criterio 3): una sola línea, con descripción y
 * precio mayor a S/ 0 (si no hubo trabajo, se cobra el diagnóstico).
 */
export const discardWorkSchema = z.object({
  description: requiredText(DISCARD_DESCRIPTION_REQUIRED, 200),
  price: amountSchema("Ingresa el precio.").refine((cents) => cents > 0, {
    error: DISCARD_PRICE_NOT_POSITIVE,
  }),
});

export type DiscardWorkInput = z.output<typeof discardWorkSchema>;
