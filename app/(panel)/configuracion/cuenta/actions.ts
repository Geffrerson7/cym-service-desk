"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";

import {
  type ActionResult,
  fail,
  failFromZod,
  ok,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import {
  accountUpdateSchema,
  passwordChangeSchema,
} from "@/lib/schemas/account";
import { changeOwnPassword, updateOwnAccount } from "@/services/account";
import { getCurrentUser } from "@/services/auth";
import { removeUserAvatar, updateUserAvatar } from "@/services/profile";

function logUnexpected(action: string, userId: string, error: unknown) {
  // Sin datos personales: ni correos ni contraseñas.
  console.error(
    `[${action}] error inesperado (usuario ${userId}):`,
    error instanceof Error ? error.name : "desconocido",
  );
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Nombre y correo de la propia cuenta (solo ADMIN_GENERAL). */
export async function updateAccountAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = accountUpdateSchema.safeParse({
    name: text(formData, "name"),
    email: text(formData, "email"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await updateOwnAccount(user, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("updateAccountAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}

/** Cambia la propia contraseña y cierra las demás sesiones. */
export async function changePasswordAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = passwordChangeSchema.safeParse({
    currentPassword: text(formData, "currentPassword"),
    newPassword: text(formData, "newPassword"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await changeOwnPassword(user, parsed.data, await headers());
    if (!result.ok) return result;
  } catch (error) {
    // Nunca se registran las contraseñas.
    logUnexpected("changePasswordAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  return ok(null);
}

/** Sube o cambia la propia foto (solo ADMIN_GENERAL). */
export async function updateOwnAvatarAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return fail("Elige una foto.", { avatar: "Elige una foto." });
  }

  try {
    // El tipo se valida en el servicio por los bytes del archivo, no por file.type.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await updateUserAvatar(user, user.id, bytes);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("updateOwnAvatarAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}

/** Quita la propia foto (vuelven las iniciales). */
export async function removeOwnAvatarAction(): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  try {
    const result = await removeUserAvatar(user, user.id);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("removeOwnAvatarAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}
