"use server";

import { refresh } from "next/cache";

import {
  type ActionResult,
  fail,
  failFromZod,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import { assignTechnicianSchema, orderNoteSchema } from "@/lib/schemas/order";
import { getCurrentUser } from "@/services/auth";
import { addOrderNote, assignTechnician } from "@/services/orders";

/** Asigna o cambia el técnico de la orden (HU-10). */
export async function assignTechnicianAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = assignTechnicianSchema.safeParse({
    technicianId: formData.get("technicianId"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await assignTechnician(
      user,
      orderId,
      parsed.data.technicianId,
    );
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[assignTechnicianAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Guarda una nota del trabajo realizado (HU-13). */
export async function addOrderNoteAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = orderNoteSchema.safeParse({ note: formData.get("note") });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await addOrderNote(user, orderId, parsed.data.note);
    if (!result.ok) return result;
  } catch (error) {
    // Sin el texto de la nota en el registro.
    console.error(
      `[addOrderNoteAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}
