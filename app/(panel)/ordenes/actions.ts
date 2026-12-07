"use server";

import { refresh } from "next/cache";

import {
  type ActionResult,
  fail,
  failFromZod,
  INVALID_FORM,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import { customerLookupSchema } from "@/lib/schemas/customer";
import { saveDraftSchema } from "@/lib/schemas/order-draft";
import { finishWorkSchema } from "@/lib/schemas/settlement";
import { fieldErrorsByPathFromZod } from "@/lib/validation";
import {
  orderCreateSchema,
  orderReentrySchema,
  orderStatusChangeSchema,
  reentrySearchSchema,
} from "@/lib/schemas/order";
import { getCurrentUser } from "@/services/auth";
import {
  changeOrderStatus,
  type CustomerMatch,
  createOrder,
  createReentryOrder,
  lookupCustomer,
  type ReentryCandidate,
  searchReentryCandidates,
} from "@/services/orders";
import { deleteOrderDraft, saveOrderDraft } from "@/services/order-drafts";
import {
  type FinishWorkForm,
  finishWork,
  getFinishWorkForm,
} from "@/services/work-settlement";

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

/** Fotos del formulario como bytes; el servicio valida su tipo y tamaño. */
async function photoBytes(formData: FormData): Promise<Uint8Array[]> {
  const files = formData
    .getAll("photos")
    .filter((file): file is File => file instanceof File && file.size > 0);
  return Promise.all(
    files.map(async (file) => new Uint8Array(await file.arrayBuffer())),
  );
}

/** Busca la orden entregada de un reingreso (HU-30, criterio 1). */
export async function searchReentryAction(
  query: string,
): Promise<ActionResult<ReentryCandidate[]>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = reentrySearchSchema.safeParse(query);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? UNEXPECTED_ERROR);
  }

  try {
    return await searchReentryCandidates(user, parsed.data);
  } catch (error) {
    logUnexpected("searchReentryAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
}

/** Registra el reingreso de una orden entregada (HU-30). */
export async function createReentryOrderAction(
  originalOrderId: string,
  _previous: ActionResult<{
    id: string;
    number: string;
    withinWarranty: boolean;
  }> | null,
  formData: FormData,
): Promise<
  ActionResult<{ id: string; number: string; withinWarranty: boolean }>
> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = orderReentrySchema.safeParse({
    branchId: text(formData, "branchId") || undefined,
    reportedFault: text(formData, "reportedFault"),
    accessories: formData.getAll("accessories"),
    accessoriesOther: text(formData, "accessoriesOther"),
    physicalConditions: formData.getAll("physicalConditions"),
    physicalNotes: text(formData, "physicalNotes"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  let result: ActionResult<{
    id: string;
    number: string;
    withinWarranty: boolean;
  }>;
  try {
    result = await createReentryOrder(
      user,
      originalOrderId,
      parsed.data,
      await photoBytes(formData),
      text(formData, "draftId") || undefined,
    );
  } catch (error) {
    logUnexpected("createReentryOrderAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  if (result.ok) refresh();
  return result;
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
    result = await createOrder(
      user,
      parsed.data,
      await photoBytes(formData),
      text(formData, "draftId") || undefined,
    );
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

/** Datos del formulario "Trabajo terminado" (HU-31) para el tablero. */
export async function getFinishWorkFormAction(
  orderId: string,
): Promise<ActionResult<FinishWorkForm>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);
  try {
    return await getFinishWorkForm(user, orderId);
  } catch (error) {
    logUnexpected("getFinishWorkFormAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
}

/**
 * "Trabajo terminado" con la liquidación (HU-31). Las líneas llegan como JSON
 * en el campo "settlement"; los precios de la cotización aprobada se toman
 * siempre de la base, nunca del navegador.
 */
export async function finishWorkAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  let raw: unknown = null;
  try {
    raw = JSON.parse(text(formData, "settlement"));
  } catch {
    raw = null;
  }
  const parsed = finishWorkSchema.safeParse(raw);
  if (!parsed.success) {
    return fail(INVALID_FORM, fieldErrorsByPathFromZod(parsed.error));
  }

  try {
    const result = await finishWork(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("finishWorkAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/**
 * "Guardar borrador" de la orden nueva o del reingreso. Recibe los valores
 * del formulario (sin fotos) y los valida con Zod: llegan del navegador.
 */
export async function saveOrderDraftAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = saveDraftSchema.safeParse(input);
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await saveOrderDraft(user, parsed.data);
    if (result.ok) refresh();
    return result;
  } catch (error) {
    logUnexpected("saveOrderDraftAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
}

/** Elimina un borrador (desde la pestaña "Borradores", con confirmación). */
export async function deleteOrderDraftAction(
  draftId: string,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);
  if (typeof draftId !== "string" || draftId.length > 40) {
    return fail(INVALID_FORM);
  }

  try {
    const result = await deleteOrderDraft(user, draftId);
    if (result.ok) refresh();
    return result;
  } catch (error) {
    logUnexpected("deleteOrderDraftAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
}
