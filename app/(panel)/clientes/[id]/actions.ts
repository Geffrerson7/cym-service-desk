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
import { customerContactSchema } from "@/lib/schemas/customer";
import { getCurrentUser } from "@/services/auth";
import { updateCustomerContact } from "@/services/customers";

/** Edita el WhatsApp y el correo del cliente (HU-23). */
export async function updateCustomerContactAction(
  id: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = customerContactSchema.safeParse({
    whatsapp: formData.get("whatsapp"),
    email: formData.get("email") ?? "",
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await updateCustomerContact(user, id, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    // Sin datos personales: ni el WhatsApp ni el correo del cliente.
    console.error(
      `[updateCustomerContactAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return ok(null);
}
