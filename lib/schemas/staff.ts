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

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_TOO_SHORT = `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
export const PASSWORD_NEEDS_UPPERCASE =
  "La contraseña debe tener al menos una letra mayúscula.";
export const PASSWORD_NEEDS_DIGIT =
  "La contraseña debe tener al menos un número.";
export const PASSWORD_NEEDS_SPECIAL =
  "La contraseña debe tener al menos un carácter especial (por ejemplo, ! @ # $ % - _).";
/** Ayuda junto al campo, con las mismas reglas que valida el esquema. */
export const PASSWORD_RULES_HINT = `Al menos ${PASSWORD_MIN_LENGTH} caracteres, con una mayúscula, un número y un carácter especial.`;

/** Cualquier carácter que no sea letra (incluidas ñ y tildes), número ni espacio. */
const SPECIAL_CHARACTER = /[^\p{L}\p{N}\s]/u;

/**
 * Contraseña que se asigna a una cuenta del personal (crear, restablecer o
 * cambiar la propia): al menos 8 caracteres, una mayúscula, un número y un
 * carácter especial.
 * El inicio de sesión no aplica estas reglas, para no bloquear cuentas creadas
 * antes de que existieran.
 */
export function passwordSchema(requiredMessage: string) {
  return z
    .string({ error: requiredMessage })
    .min(1, { error: requiredMessage })
    .min(PASSWORD_MIN_LENGTH, { error: PASSWORD_TOO_SHORT })
    .max(128, { error: "La contraseña es demasiado larga." })
    .regex(/\p{Lu}/u, { error: PASSWORD_NEEDS_UPPERCASE })
    .regex(/\d/, { error: PASSWORD_NEEDS_DIGIT })
    .regex(SPECIAL_CHARACTER, { error: PASSWORD_NEEDS_SPECIAL });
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
