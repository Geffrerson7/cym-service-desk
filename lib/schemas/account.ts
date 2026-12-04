import { z } from "zod";

import { emailSchema, nameSchema, passwordSchema } from "@/lib/schemas/staff";

/** Datos de la propia cuenta del ADMIN_GENERAL (Configuración > Cuenta). */
export const accountUpdateSchema = z.object({
  name: nameSchema,
  email: emailSchema,
});

export type AccountUpdateInput = z.infer<typeof accountUpdateSchema>;

export const PASSWORDS_DO_NOT_MATCH = "Las contraseñas no coinciden.";
export const SAME_PASSWORD =
  "La nueva contraseña debe ser distinta de la actual.";

/** Cambiar la propia contraseña: pide la actual y la nueva dos veces. */
export const passwordChangeSchema = z
  .object({
    currentPassword: z
      .string({ error: "Ingresa tu contraseña actual." })
      .min(1, { error: "Ingresa tu contraseña actual." })
      .max(128, { error: "La contraseña es demasiado larga." }),
    newPassword: passwordSchema("Ingresa la nueva contraseña."),
    confirmPassword: z
      .string({ error: "Repite la nueva contraseña." })
      .min(1, { error: "Repite la nueva contraseña." }),
  })
  .superRefine((values, context) => {
    if (
      values.newPassword &&
      values.confirmPassword &&
      values.newPassword !== values.confirmPassword
    ) {
      context.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: PASSWORDS_DO_NOT_MATCH,
      });
    }
    if (values.newPassword && values.newPassword === values.currentPassword) {
      context.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: SAME_PASSWORD,
      });
    }
  });

export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;
