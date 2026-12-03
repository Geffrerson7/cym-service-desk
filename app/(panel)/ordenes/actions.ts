"use server";

import { refresh } from "next/cache";

import {
  type ActionResult,
  fail,
  failFromZod,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import { customerLookupSchema } from "@/lib/schemas/customer";
import {
  orderCreateSchema,
  orderStatusChangeSchema,
} from "@/lib/schemas/order";
import { getCurrentUser } from "@/services/auth";
import {
  changeOrderStatus,
  type CustomerMatch,
  createOrder,
  lookupCustomer,
} from "@/services/orders";

function logUnexpected(action: string, userId: string, error: unknown) {
  // Sin datos personales: ni DNI/RUC, ni teléfonos, ni correos.
  console.error(
    `[${action}] error inesperado (usuario ${userId}):`,
    error instanceof Error ? error.name : "desconocido",
  );
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Autocompleta los datos del cliente al escribir su DNI o RUC (HU-05). */
export async function lookupCustomerAction(
  documentType: string,
  documentNumber: string,
): Promise<ActionResult<CustomerMatch | null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = customerLookupSchema.safeParse({
    documentType,
    documentNumber,
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    return await lookupCustomer(
      user,
      parsed.data.documentType,
      parsed.data.documentNumber,
    );
  } catch (error) {
    logUnexpected("lookupCustomerAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
}

/** Registra una orden de servicio (HU-04 a HU-07). */
export async function createOrderAction(
  _previous: ActionResult<{ id: string; number: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string; number: string }>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = orderCreateSchema.safeParse({
    type: formData.get("type") ?? undefined,
    branchId: text(formData, "branchId") || undefined,
    documentType: formData.get("documentType") ?? undefined,
    documentNumber: text(formData, "documentNumber"),
    name: text(formData, "name"),
    whatsapp: text(formData, "whatsapp"),
    email: text(formData, "email"),
    equipmentTypeId: text(formData, "equipmentTypeId"),
    brand: text(formData, "brand"),
    model: text(formData, "model"),
    serialNumber: text(formData, "serialNumber"),
    reportedFault: text(formData, "reportedFault"),
    accessories: formData.getAll("accessories"),
    accessoriesOther: text(formData, "accessoriesOther"),
    physicalConditions: formData.getAll("physicalConditions"),
    physicalNotes: text(formData, "physicalNotes"),
    purchaseReceipt: text(formData, "purchaseReceipt"),
    purchaseDate: text(formData, "purchaseDate"),
    warrantyMonths: text(formData, "warrantyMonths"),
    warrantyException: formData.get("warrantyException") === "on",
  });
  if (!parsed.success) return failFromZod(parsed.error);

  let result: ActionResult<{ id: string; number: string }>;
  try {
    // El tipo y el tamaño de cada foto se validan en el servicio, por sus bytes.
    const files = formData
      .getAll("photos")
      .filter((file): file is File => file instanceof File && file.size > 0);
    const photos = await Promise.all(
      files.map(async (file) => new Uint8Array(await file.arrayBuffer())),
    );
    result = await createOrder(user, parsed.data, photos);
  } catch (error) {
    logUnexpected("createOrderAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  if (result.ok) refresh();
  return result;
}

/**
 * Cambia el estado de una orden desde el tablero del técnico (HU-14). Si la
 * acción exige texto, lo comprueba el servicio con la máquina de estados.
 */
export async function changeOrderStatusAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = orderStatusChangeSchema(null).safeParse({
    action: text(formData, "action"),
    expectedStatus: text(formData, "expectedStatus"),
    detail: text(formData, "detail"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    // Sin el texto del diagnóstico en el registro.
    const result = await changeOrderStatus(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("changeOrderStatusAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}
