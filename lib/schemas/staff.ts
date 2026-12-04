import { z } from "zod";

import { requiredText } from "@/lib/schemas/common";

/** Roles que el ADMIN_GENERAL puede crear (HU-03). */
export const STAFF_ROLES = ["ADMIN_SUCURSAL", "TECNICO"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const branchIdSchema = z
  .string({ error: "Elige la sucursal." })
  .min(1, { error: "Elige la sucursal." });

export const nameSchema = requiredText("Ingresa el nombre.", 80);
export const emailSchema = z
  .string({ error: "Ingresa el correo." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Ingresa un correo válido." }));
const roleSchema = z.enum(STAFF_ROLES, { error: "Elige el rol." });

export function passwordSchema(requiredMessage: string) {
  return z
    .string({ error: requiredMessage })
    .min(1, { error: requiredMessage })
    .min(8, { error: "La contraseña debe tener al menos 8 caracteres." })
    .max(128, { error: "La contraseña es demasiado larga." });
}

export const staffCreateSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema("Ingresa la contraseña inicial."),
  role: roleSchema,
  branchId: branchIdSchema,
});

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

/** Editar una cuenta: nombre, correo y rol. La sucursal se cambia aparte. */
export const staffUpdateSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  role: roleSchema,
});

export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;

export const staffBranchSchema = z.object({ branchId: branchIdSchema });

export const staffFiltersSchema = z.object({
  branchId: z.string().min(1).optional().catch(undefined),
  role: z.enum(STAFF_ROLES).optional().catch(undefined),
});

export type StaffFilters = z.infer<typeof staffFiltersSchema>;

/** Restablecer la contraseña de una cuenta (lo hace el administrador general). */
export const staffPasswordSchema = z.object({
  password: passwordSchema("Ingresa la nueva contraseña."),
});
