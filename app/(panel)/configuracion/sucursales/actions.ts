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
import { WEEK_DAYS } from "@/lib/schedule";
import { branchSchema } from "@/lib/schemas/branch";
import { getCurrentUser } from "@/services/auth";
import {
  createBranch,
  setBranchActive,
  updateBranch,
} from "@/services/branches";

// Los formularios viven en modales: al guardar se refresca la página (refresh)
// en lugar de redirigir, y el modal se cierra en el cliente.

/** Días marcados en el formulario: day-N (casilla), opens-N y closes-N (horas). */
function readSchedule(formData: FormData) {
  return WEEK_DAYS.filter(({ day }) => formData.get(`day-${day}`) === "on").map(
    ({ day }) => ({
      day,
      opens: String(formData.get(`opens-${day}`) ?? ""),
      closes: String(formData.get(`closes-${day}`) ?? ""),
    }),
  );
}

function readBranchForm(formData: FormData) {
  return branchSchema.safeParse({
    name: formData.get("name"),
    prefix: formData.get("prefix"),
    address: formData.get("address"),
    whatsapp: formData.get("whatsapp"),
    openingSchedule: readSchedule(formData),
  });
}

function logUnexpected(action: string, userId: string, error: unknown) {
  console.error(
    `[${action}] error inesperado (usuario ${userId}):`,
    error instanceof Error ? error.name : "desconocido",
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
  refresh();
  return ok(null);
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
  refresh();
  return ok(null);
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
  refresh();
  return ok(null);
}
