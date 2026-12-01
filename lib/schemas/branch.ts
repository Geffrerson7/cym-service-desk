import { z } from "zod";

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
  openingHours: requiredText("Ingresa el horario de atención.", 120),
});

export type BranchInput = z.infer<typeof branchSchema>;
