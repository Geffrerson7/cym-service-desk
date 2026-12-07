import { z } from "zod";

import { scheduleSchema } from "@/lib/schedule";
import { requiredText, whatsappSchema } from "@/lib/schemas/common";

export const branchSchema = z.object({
  name: requiredText("Ingresa el nombre de la sucursal.", 80),
  prefix: z
    .string({ error: "Ingresa el prefijo." })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, { error: "El prefijo debe tener 3 letras (A-Z)." }),
  address: requiredText("Ingresa la dirección.", 200),
  whatsapp: whatsappSchema,
  openingSchedule: scheduleSchema,
});

export type BranchInput = z.infer<typeof branchSchema>;

/** Búsqueda del listado de sucursales (?buscar=): por nombre, hasta 80 caracteres. */
export const branchFiltersSchema = z.object({
  query: z
    .string()
    .trim()
    .max(80)
    .transform((value) => value || undefined)
    .optional()
    .catch(undefined),
});

export type BranchFilters = z.infer<typeof branchFiltersSchema>;
