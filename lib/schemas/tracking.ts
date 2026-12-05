import { z } from "zod";

/**
 * Documento del titular para abrir la consulta de seguimiento (HU-20):
 * DNI de 8 dígitos o RUC de 11. Se aceptan espacios, que se quitan.
 */
export const trackingAccessSchema = z.object({
  document: z
    .string({ error: "Escribe tu DNI o RUC." })
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(
      z
        .string()
        .min(1, { error: "Escribe tu DNI o RUC." })
        .regex(/^(\d{8}|\d{11})$/, {
          error: "Escribe un DNI de 8 dígitos o un RUC de 11 dígitos.",
        }),
    ),
});

export type TrackingAccessInput = z.infer<typeof trackingAccessSchema>;
