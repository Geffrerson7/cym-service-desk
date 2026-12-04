// Propia cuenta del ADMIN_GENERAL (Configuración > Cuenta): nombre, correo y
// contraseña. La foto se cambia con services/profile.ts. DEMO solo lee.

import { isAPIError } from "better-auth/api";

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { auth } from "@/lib/auth";
import type {
  AccountUpdateInput,
  PasswordChangeInput,
} from "@/lib/schemas/account";
import { updateUserProfile } from "@/repositories/user-repository";
import type { SessionUser } from "@/services/auth";
import { checkGlobalSettingsMutation } from "@/services/authorization";

export const EMAIL_TAKEN = "Ya existe una cuenta con este correo.";
export const WRONG_CURRENT_PASSWORD = "La contraseña actual no es correcta.";

export async function updateOwnAccount(
  user: SessionUser,
  input: AccountUpdateInput,
): Promise<ActionResult<null>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const updated = await updateUserProfile(user.id, input);
  if (!updated) return fail(EMAIL_TAKEN, { email: EMAIL_TAKEN });
  return ok(null);
}

/**
 * Cambia la propia contraseña con Better Auth: verifica la actual, guarda la
 * nueva y cierra las demás sesiones (la actual sigue abierta con una nueva).
 */
export async function changeOwnPassword(
  user: SessionUser,
  input: PasswordChangeInput,
  requestHeaders: Headers,
): Promise<ActionResult<null>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        revokeOtherSessions: true,
      },
      headers: requestHeaders,
    });
  } catch (error) {
    // Better Auth responde con un error de API si la contraseña actual no coincide.
    if (isAPIError(error)) {
      return fail(WRONG_CURRENT_PASSWORD, {
        currentPassword: WRONG_CURRENT_PASSWORD,
      });
    }
    throw error;
  }
  return ok(null);
}
