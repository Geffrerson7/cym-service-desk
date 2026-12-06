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
import { tariffsSchema } from "@/lib/schemas/settings";
import { getCurrentUser } from "@/services/auth";
import { updateTariffs } from "@/services/settings";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Tarifas globales (solo ADMIN_GENERAL; DEMO se rechaza en el servicio). */
export async function updateTariffsAction(
  _previous: ActionResult<{ changed: boolean }> | null,
  formData: FormData,
): Promise<ActionResult<{ changed: boolean }>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = tariffsSchema.safeParse({
    minDiagnosisFee: text(formData, "minDiagnosisFee"),
    managementFee: text(formData, "managementFee"),
    serviceWarrantyDays: text(formData, "serviceWarrantyDays"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  let result: ActionResult<{ changed: boolean }>;
  try {
    result = await updateTariffs(user, parsed.data);
  } catch (error) {
    console.error(
      `[updateTariffsAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  if (!result.ok) return result;
  refresh();
  return ok(result.data);
}
