"use server";

import { redirect } from "next/navigation";

import {
  type ActionResult,
  fail,
  failFromZod,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import { branchSchema } from "@/lib/schemas/branch";
import { getCurrentUser } from "@/services/auth";
import {
  createBranch,
  setBranchActive,
  updateBranch,
} from "@/services/branches";

const LIST_PATH = "/configuracion/sucursales";

function readBranchForm(formData: FormData) {
  return branchSchema.safeParse({
    name: formData.get("name"),
    prefix: formData.get("prefix"),
    address: formData.get("address"),
    whatsapp: formData.get("whatsapp"),
    openingHours: formData.get("openingHours"),
  });
}

function logUnexpected(action: string, userId: string, error: unknown) {
  console.error(
    `[${action}] error inesperado (usuario ${userId}):`,
    error instanceof Error ? `${error.name}: ${error.message}` : "desconocido",
  );
}

export async function createBranchAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = readBranchForm(formData);
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await createBranch(user, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("createBranchAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  redirect(LIST_PATH);
}

export async function updateBranchAction(
  id: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = readBranchForm(formData);
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await updateBranch(user, id, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("updateBranchAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  redirect(LIST_PATH);
}

export async function setBranchActiveAction(
  id: string,
  isActive: boolean,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  try {
    const result = await setBranchActive(user, id, isActive);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("setBranchActiveAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  redirect(LIST_PATH);
}
