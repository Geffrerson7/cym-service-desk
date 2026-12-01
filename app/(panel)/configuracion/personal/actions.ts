"use server";

import { redirect } from "next/navigation";

import {
  type ActionResult,
  fail,
  failFromZod,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import { staffBranchSchema, staffCreateSchema } from "@/lib/schemas/staff";
import { getCurrentUser } from "@/services/auth";
import {
  changeStaffBranch,
  createStaffAccount,
  setStaffActive,
} from "@/services/staff";

const LIST_PATH = "/configuracion/personal";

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
  redirect(LIST_PATH);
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
  redirect(`${LIST_PATH}/${id}`);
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
  redirect(`${LIST_PATH}/${id}`);
}
