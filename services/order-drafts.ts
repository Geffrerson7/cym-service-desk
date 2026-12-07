// Borradores de orden (decisión del cliente posterior a docs/): guardar a
// medias el formulario de orden nueva o de reingreso y continuarlo después.
// - Un borrador no es una orden: no consume número ni crea enlace de seguimiento.
// - Sin fotos: se adjuntan al registrar la orden.
// - Lo ven y lo editan los administradores de su sucursal y el ADMIN_GENERAL
//   (todos). DEMO los ve, pero no guarda, continúa ni elimina. El técnico no.
// - Vence a los 7 días sin cambios: el listado lo oculta y lo borra.
// - Al registrar la orden, el borrador se elimina en la misma transacción
//   (repositories/order-repository.ts).

import type { Prisma } from "@/generated/prisma/client";
import type { OrderDraftKind } from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { formatPlainDate, toLimaPlainDate } from "@/lib/dates";
import { type Paginated, paginate, PAGE_SIZE } from "@/lib/pagination";
import {
  DRAFT_EMPTY,
  isEmptyNewOrderDraft,
  type NewOrderDraftValues,
  newOrderDraftSchema,
  type ReentryDraftValues,
  reentryDraftSchema,
  type SaveDraftInput,
} from "@/lib/schemas/order-draft";
import * as draftRepository from "@/repositories/order-draft-repository";
import type { DraftScope } from "@/repositories/order-draft-repository";
import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

/** Días sin cambios tras los que un borrador vence. */
export const DRAFT_TTL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const DRAFT_NOT_FOUND =
  "Este borrador ya no existe: venció o alguien lo eliminó o lo registró.";
export const DRAFT_ORIGINAL_UNAVAILABLE =
  "La orden original ya no está entregada: no se puede guardar el reingreso.";

/** Fecha desde la que un borrador sigue vigente. */
export function draftCutoff(now: Date): Date {
  return new Date(now.getTime() - DRAFT_TTL_DAYS * DAY_MS);
}

/**
 * Alcance de lectura según el rol: todas las sucursales (ADMIN_GENERAL y
 * DEMO), la propia (ADMIN_SUCURSAL) o ninguno (TECNICO).
 */
function readScope(user: SessionUser, now: Date): DraftScope | null {
  const since = draftCutoff(now);
  if (user.role === "ADMIN_GENERAL" || user.role === "DEMO") {
    return { branchId: null, since };
  }
  if (user.role === "ADMIN_SUCURSAL" && user.branchId) {
    return { branchId: user.branchId, since };
  }
  return null;
}

/** Alcance para guardar o eliminar; DEMO es de solo lectura. */
function writeScope(
  user: SessionUser,
  now: Date,
): { ok: true; scope: DraftScope } | { ok: false; error: string } {
  if (user.role === "DEMO") return { ok: false, error: DEMO_READ_ONLY };
  const scope = readScope(user, now);
  return scope ? { ok: true, scope } : { ok: false, error: FORBIDDEN };
}

// ── Listado (pestaña "Borradores" de Órdenes) ──────────────────

export type OrderDraftListItem = {
  id: string;
  kind: OrderDraftKind;
  customerName: string | null;
  documentNumber: string | null;
  equipment: string | null;
  branchName: string | null;
  /** Reingreso: número de la orden original. */
  originalNumber: string | null;
  updatedAt: Date;
  updatedByName: string;
  /** Último día de vigencia (dd/mm/aaaa, Lima). */
  expiresOn: string;
};

/** Cuántos borradores vigentes ve el usuario (para la pestaña). null si no los ve. */
export async function countOrderDrafts(
  user: SessionUser,
  now = new Date(),
): Promise<number | null> {
  const scope = readScope(user, now);
  return scope ? draftRepository.countDrafts(scope) : null;
}

/** Una página de borradores vigentes. Borra de paso los vencidos. null si no los ve. */
export async function listOrderDrafts(
  user: SessionUser,
  page: number,
  now = new Date(),
): Promise<Paginated<OrderDraftListItem> | null> {
  const scope = readScope(user, now);
  if (!scope) return null;
  await draftRepository.deleteExpiredDrafts(scope.since);

  const pagination = paginate({
    total: await draftRepository.countDrafts(scope),
    page,
    pageSize: PAGE_SIZE,
  });
  const drafts = await draftRepository.listDrafts(scope, {
    skip: pagination.skip,
    take: pagination.pageSize,
  });
  return {
    pagination,
    items: drafts.map((draft) => ({
      id: draft.id,
      kind: draft.kind,
      customerName: draft.customerName,
      documentNumber: draft.documentNumber,
      equipment: draft.equipment,
      branchName: draft.branch?.name ?? null,
      originalNumber: draft.originalOrder?.number ?? null,
      updatedAt: draft.updatedAt,
      updatedByName: draft.updatedBy.name,
      expiresOn: formatPlainDate(
        toLimaPlainDate(
          new Date(draft.updatedAt.getTime() + DRAFT_TTL_DAYS * DAY_MS),
        ),
      ),
    })),
  };
}

// ── Continuar un borrador ──────────────────────────────────────

export type OrderDraftForForm =
  | { id: string; kind: "NEW_ORDER"; values: NewOrderDraftValues }
  | {
      id: string;
      kind: "REENTRY";
      values: ReentryDraftValues;
      originalOrderId: string;
      originalNumber: string;
    };

/**
 * Borrador vigente con sus valores, para abrir el formulario. null si no
 * existe, venció o el usuario no puede continuarlo (DEMO tampoco).
 */
export async function getOrderDraftForForm(
  user: SessionUser,
  id: string,
  now = new Date(),
): Promise<OrderDraftForForm | null> {
  const access = writeScope(user, now);
  if (!access.ok) return null;
  const draft = await draftRepository.findDraft(id, access.scope);
  if (!draft) return null;

  if (draft.kind === "NEW_ORDER") {
    // Valores ya guardados: si no se pueden leer, se empieza de nuevo.
    const values = newOrderDraftSchema.safeParse(draft.data);
    return {
      id: draft.id,
      kind: "NEW_ORDER",
      values: values.success ? values.data : newOrderDraftSchema.parse({}),
    };
  }
  if (!draft.originalOrderId || !draft.originalOrder) return null;
  const values = reentryDraftSchema.safeParse(draft.data);
  return {
    id: draft.id,
    kind: "REENTRY",
    values: values.success ? values.data : reentryDraftSchema.parse({}),
    originalOrderId: draft.originalOrderId,
    originalNumber: draft.originalOrder.number,
  };
}

/**
 * Para registrar la orden desde un borrador: devuelve el id solo si el
 * usuario puede usarlo (así la transacción de la orden lo elimina). Si no
 * existe o no le corresponde, devuelve null y la orden se registra igual.
 */
export async function usableDraftId(
  user: SessionUser,
  id: string | undefined,
  kind: OrderDraftKind,
  now = new Date(),
): Promise<string | null> {
  if (!id) return null;
  const access = writeScope(user, now);
  if (!access.ok) return null;
  const draft = await draftRepository.findDraft(id, access.scope);
  return draft && draft.kind === kind ? draft.id : null;
}

// ── Guardar y eliminar ─────────────────────────────────────────

/** Sucursal del borrador: la propia (ADMIN_SUCURSAL) o la elegida, si existe y está activa. */
async function draftBranchId(
  user: SessionUser,
  chosen: string,
): Promise<string | null> {
  if (user.role === "ADMIN_SUCURSAL") return user.branchId;
  if (!chosen) return null;
  return (await draftRepository.findActiveBranchId(chosen))?.id ?? null;
}

function equipmentSummary(parts: (string | null | undefined)[]): string | null {
  const text = parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" · ");
  return text || null;
}

/** "Guardar borrador": crea uno nuevo o actualiza el que se está continuando. */
export async function saveOrderDraft(
  user: SessionUser,
  input: SaveDraftInput,
  now = new Date(),
): Promise<ActionResult<{ id: string }>> {
  const access = writeScope(user, now);
  if (!access.ok) return fail(access.error);

  let write: draftRepository.DraftWrite;
  if (input.kind === "NEW_ORDER") {
    const values = input.values;
    if (isEmptyNewOrderDraft(values)) return fail(DRAFT_EMPTY);
    const equipmentType = values.equipmentTypeId
      ? await draftRepository.findEquipmentTypeName(values.equipmentTypeId)
      : null;
    write = {
      kind: "NEW_ORDER",
      branchId: await draftBranchId(user, values.branchId),
      originalOrderId: null,
      data: values as Prisma.InputJsonValue,
      customerName: values.name || null,
      documentNumber: values.documentNumber || null,
      equipment: equipmentSummary([
        equipmentType?.name,
        values.brand,
        values.model,
      ]),
      actorId: user.id,
    };
  } else {
    const original = await draftRepository.findReentryOriginal(
      input.originalOrderId,
    );
    if (!original || original.status !== "ENTREGADO") {
      return fail(DRAFT_ORIGINAL_UNAVAILABLE);
    }
    write = {
      kind: "REENTRY",
      branchId: await draftBranchId(user, input.values.branchId),
      originalOrderId: original.id,
      data: input.values as Prisma.InputJsonValue,
      customerName: original.customer.name,
      documentNumber: original.customer.documentNumber,
      equipment: equipmentSummary([
        original.equipmentType.name,
        original.brand,
        original.model,
      ]),
      actorId: user.id,
    };
  }

  if (input.draftId) {
    const current = await draftRepository.findDraft(
      input.draftId,
      access.scope,
    );
    if (!current || current.kind !== write.kind) return fail(DRAFT_NOT_FOUND);
    const saved = await draftRepository.updateDraft(
      input.draftId,
      access.scope,
      write,
    );
    return saved ? ok({ id: input.draftId }) : fail(DRAFT_NOT_FOUND);
  }
  return ok(await draftRepository.createDraft(write));
}

/** Elimina un borrador (con confirmación en la pantalla). */
export async function deleteOrderDraft(
  user: SessionUser,
  id: string,
  now = new Date(),
): Promise<ActionResult<null>> {
  const access = writeScope(user, now);
  if (!access.ok) return fail(access.error);
  const deleted = await draftRepository.deleteDraft(id, access.scope);
  return deleted ? ok(null) : fail(DRAFT_NOT_FOUND);
}
