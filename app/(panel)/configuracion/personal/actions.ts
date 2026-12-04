"use server";

import { refresh } from "next/cache";

import {
  type ActionResult,
  fail,
  failFromZod,
  ok,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import {
  staffBranchSchema,
  staffCreateSchema,
  staffPasswordSchema,
  staffUpdateSchema,
} from "@/lib/schemas/staff";
import { getCurrentUser } from "@/services/auth";
import { removeUserAvatar, updateUserAvatar } from "@/services/profile";
import {
  changeStaffBranch,
  createStaffAccount,
  resetStaffPassword,
  setStaffActive,
  updateStaffAccount,
} from "@/services/staff";

// Los formularios viven en modales: al guardar se refresca la página (refresh)
// en lugar de redirigir, y el modal se cierra en el cliente.

function logUnexpected(action: string, userId: string, error: unknown) {
  // Sin datos personales: ni correos ni contraseñas.
  console.error(
    `[${action}] error inesperado (usuario ${userId}):`,
    error instanceof Error ? error.name : "desconocido",
  );
}

export async function createStaffAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = staffCreateSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role"),
    branchId: formData.get("branchId"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await createStaffAccount(user, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("createStaffAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}

/** Edita nombre, correo y rol de una cuenta del personal. */
export async function updateStaffAction(
  id: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = staffUpdateSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await updateStaffAccount(user, id, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("updateStaffAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}

/** Restablece la contraseña de una cuenta y cierra sus sesiones. */
export async function resetStaffPasswordAction(
  id: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = staffPasswordSchema.safeParse({
    password: formData.get("password"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await resetStaffPassword(user, id, parsed.data.password);
    if (!result.ok) return result;
  } catch (error) {
    // Nunca se registra la contraseña.
    logUnexpected("resetStaffPasswordAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  return ok(null);
}

export async function changeStaffBranchAction(
  id: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = staffBranchSchema.safeParse({
    branchId: formData.get("branchId"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await changeStaffBranch(user, id, parsed.data.branchId);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("changeStaffBranchAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}

export async function setStaffActiveAction(
  id: string,
  isActive: boolean,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  try {
    const result = await setStaffActive(user, id, isActive);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("setStaffActiveAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}

/** Sube o cambia la foto de una cuenta del personal (solo ADMIN_GENERAL). */
export async function updateStaffAvatarAction(
  id: string,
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
    const result = await updateUserAvatar(user, id, bytes);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("updateStaffAvatarAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}

/** Quita la foto de una cuenta del personal (vuelven las iniciales). */
export async function removeStaffAvatarAction(
  id: string,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  try {
    const result = await removeUserAvatar(user, id);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("removeStaffAvatarAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}
