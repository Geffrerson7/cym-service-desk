import { z } from "zod";

import { requiredText } from "@/lib/schemas/common";

/** Roles que el ADMIN_GENERAL puede crear (HU-03). */
export const STAFF_ROLES = ["ADMIN_SUCURSAL", "TECNICO"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const branchIdSchema = z
  .string({ error: "Elige la sucursal." })
  .min(1, { error: "Elige la sucursal." });

export const staffCreateSchema = z.object({
  name: requiredText("Ingresa el nombre.", 80),
  email: z
    .string({ error: "Ingresa el correo." })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Ingresa un correo válido." })),
  password: z
    .string({ error: "Ingresa la contraseña inicial." })
    .min(8, { error: "La contraseña debe tener al menos 8 caracteres." })
    .max(128, { error: "La contraseña es demasiado larga." }),
  role: z.enum(STAFF_ROLES, { error: "Elige el rol." }),
  branchId: branchIdSchema,
});

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

export const staffBranchSchema = z.object({ branchId: branchIdSchema });

export const staffFiltersSchema = z.object({
  branchId: z.string().min(1).optional().catch(undefined),
  role: z.enum(STAFF_ROLES).optional().catch(undefined),
});

export type StaffFilters = z.infer<typeof staffFiltersSchema>;
