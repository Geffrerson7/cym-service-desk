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
import {
  assignTechnicianSchema,
  orderDeliverySchema,
  orderEditSchema,
  orderNoteSchema,
  orderRevertSchema,
  orderTransferSchema,
  staExternalQuoteSchema,
  staCreditNoteSchema,
  staReturnSchema,
  staUserFaultSchema,
  staShipmentSchema,
  warrantyPurchaseSchema,
} from "@/lib/schemas/order";
import { quoteSchema } from "@/lib/schemas/quote";
import { discardWorkSchema } from "@/lib/schemas/settlement";
import { fieldErrorsByPathFromZod } from "@/lib/validation";
import { getCurrentUser } from "@/services/auth";
import {
  addOrderNote,
  assignTechnician,
  deliverOrder,
  editOrderDetails,
  registerStaCreditNote,
  registerStaExternalQuote,
  registerStaReturn,
  registerStaShipment,
  registerWarrantyPurchase,
  revertOrderStatus,
  transferOrder,
} from "@/services/orders";
import { saveQuote } from "@/services/quotes";
import { saveDiscardWork } from "@/services/work-settlement";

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

/** Registra la entrega del equipo al cliente (HU-15). */
export async function deliverOrderAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = orderDeliverySchema.safeParse({
    expectedStatus: formData.get("expectedStatus"),
    accessoriesChecked: formData.get("accessoriesChecked") === "on",
    expectedTotalCents: text(formData, "expectedTotalCents"),
    paymentMethod: text(formData, "paymentMethod"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await deliverOrder(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[deliverOrderAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Corrige los datos del equipo y la falla reportada de la orden. */
export async function editOrderAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = orderEditSchema.safeParse({
    equipmentTypeId: text(formData, "equipmentTypeId"),
    brand: text(formData, "brand"),
    model: text(formData, "model"),
    serialNumber: text(formData, "serialNumber"),
    reportedFault: text(formData, "reportedFault"),
    reason: text(formData, "reason"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await editOrderDetails(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[editOrderAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Registra los datos de compra de una orden de garantía (HU-16). */
export async function registerWarrantyPurchaseAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = warrantyPurchaseSchema.safeParse({
    purchaseReceipt: text(formData, "purchaseReceipt"),
    purchaseDate: text(formData, "purchaseDate"),
    warrantyMonths: text(formData, "warrantyMonths"),
    warrantyException: formData.get("warrantyException") === "on",
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await registerWarrantyPurchase(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[registerWarrantyPurchaseAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Registra o corrige el envío a la marca (HU-18). */
export async function registerStaShipmentAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = staShipmentSchema.safeParse({
    staName: text(formData, "staName"),
    staSentAt: text(formData, "staSentAt"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await registerStaShipment(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[registerStaShipmentAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Registra la respuesta de la marca y el retorno del equipo (HU-19). */
export async function registerStaReturnAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const resolution = text(formData, "resolution");
  // "Falla de usuario" cobra la gestión que fija el STA.
  const parsed = (
    resolution === "USER_FAULT" ? staUserFaultSchema : staReturnSchema
  ).safeParse({
    resolution,
    returnedAt: text(formData, "returnedAt"),
    managementFee: text(formData, "managementFee"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await registerStaReturn(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[registerStaReturnAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Registra la cotización externa de la marca (HU-28). */
export async function registerStaExternalQuoteAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = staExternalQuoteSchema.safeParse({
    amount: text(formData, "amount"),
    managementFee: text(formData, "managementFee"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await registerStaExternalQuote(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[registerStaExternalQuoteAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Registra la nota de crédito de la marca y cierra la orden (HU-29). */
export async function registerStaCreditNoteAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = staCreditNoteSchema.safeParse({
    creditNoteType: text(formData, "creditNoteType"),
    product: text(formData, "product"),
    balance: text(formData, "balance"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await registerStaCreditNote(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[registerStaCreditNoteAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Deshace el último cambio de estado (solo ADMIN_GENERAL). */
export async function revertOrderStatusAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = orderRevertSchema.safeParse({
    expectedStatus: text(formData, "expectedStatus"),
    reason: text(formData, "reason"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await revertOrderStatus(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[revertOrderStatusAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/**
 * Transfiere la orden a otra sucursal (HU-24). Si quien la transfirió ya no
 * puede verla (administrador de origen), no se refresca el detalle: el
 * navegador vuelve al listado.
 */
export async function transferOrderAction(
  orderId: string,
  _previous: ActionResult<{ branchName: string; stillVisible: boolean }> | null,
  formData: FormData,
): Promise<ActionResult<{ branchName: string; stillVisible: boolean }>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = orderTransferSchema.safeParse({
    toBranchId: text(formData, "toBranchId"),
    reason: text(formData, "reason"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await transferOrder(user, orderId, parsed.data);
    if (!result.ok) return result;
    if (result.data.stillVisible) refresh();
    return result;
  } catch (error) {
    console.error(
      `[transferOrderAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
}

/** Lee la cotización que el formulario envía como JSON en el campo "quote". */
function readQuote(formData: FormData): unknown {
  try {
    return JSON.parse(text(formData, "quote"));
  } catch {
    return null;
  }
}

/**
 * Registra la cotización o corrige la pendiente (HU-26). Solo el
 * ADMIN_SUCURSAL de la sucursal de la orden o el ADMIN_GENERAL; los montos y
 * el total se recalculan en el servidor.
 */
export async function saveQuoteAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = quoteSchema.safeParse(readQuote(formData));
  if (!parsed.success) {
    return fail(INVALID_FORM, fieldErrorsByPathFromZod(parsed.error));
  }

  try {
    const result = await saveQuote(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[saveQuoteAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Registra o corrige el trabajo de descarte (HU-31, criterio 3). */
export async function saveDiscardWorkAction(
  orderId: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = discardWorkSchema.safeParse({
    description: text(formData, "description"),
    price: text(formData, "price"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await saveDiscardWork(user, orderId, parsed.data);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[saveDiscardWorkAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Quita el trabajo de descarte (HU-31, criterio 3). */
export async function removeDiscardWorkAction(
  orderId: string,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  try {
    const result = await saveDiscardWork(user, orderId, null);
    if (!result.ok) return result;
  } catch (error) {
    console.error(
      `[removeDiscardWorkAction] error inesperado (usuario ${user.id}):`,
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}
