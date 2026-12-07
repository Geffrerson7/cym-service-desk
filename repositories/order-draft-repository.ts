import type { Prisma } from "@/generated/prisma/client";
import type { OrderDraftKind } from "@/generated/prisma/enums";
import { prisma } from "@/db/prisma";

/**
 * Borradores que puede ver alguien: los de una sucursal o, con `null`, todos
 * (administrador general y demo). Solo los cambiados desde `since` (vigentes).
 */
export type DraftScope = { branchId: string | null; since: Date };

function scopeWhere(scope: DraftScope): Prisma.OrderDraftWhereInput {
  return {
    updatedAt: { gte: scope.since },
    ...(scope.branchId ? { branchId: scope.branchId } : {}),
  };
}

const draftListSelect = {
  id: true,
  kind: true,
  customerName: true,
  documentNumber: true,
  equipment: true,
  createdAt: true,
  updatedAt: true,
  branch: { select: { name: true } },
  originalOrder: { select: { number: true } },
  updatedBy: { select: { name: true } },
} satisfies Prisma.OrderDraftSelect;

export function countDrafts(scope: DraftScope) {
  return prisma.orderDraft.count({ where: scopeWhere(scope) });
}

/** Una página de borradores, del cambio más reciente al más antiguo (orden estable). */
export function listDrafts(
  scope: DraftScope,
  page: { skip: number; take: number },
) {
  return prisma.orderDraft.findMany({
    where: scopeWhere(scope),
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    skip: page.skip,
    take: page.take,
    select: draftListSelect,
  });
}

/** Un borrador vigente dentro del alcance, con todo lo necesario para continuarlo. */
export function findDraft(id: string, scope: DraftScope) {
  return prisma.orderDraft.findFirst({
    where: { id, ...scopeWhere(scope) },
    select: {
      id: true,
      kind: true,
      branchId: true,
      originalOrderId: true,
      data: true,
      originalOrder: { select: { number: true } },
    },
  });
}

/** Borra los borradores vencidos (sin cambios desde antes de `before`). */
export function deleteExpiredDrafts(before: Date) {
  return prisma.orderDraft.deleteMany({ where: { updatedAt: { lt: before } } });
}

export type DraftWrite = {
  kind: OrderDraftKind;
  branchId: string | null;
  originalOrderId: string | null;
  data: Prisma.InputJsonValue;
  customerName: string | null;
  documentNumber: string | null;
  equipment: string | null;
  actorId: string;
};

export function createDraft(draft: DraftWrite) {
  const { actorId, ...data } = draft;
  return prisma.orderDraft.create({
    data: { ...data, createdById: actorId, updatedById: actorId },
    select: { id: true },
  });
}

/** Actualiza un borrador vigente dentro del alcance. false si ya no existe. */
export async function updateDraft(
  id: string,
  scope: DraftScope,
  draft: DraftWrite,
): Promise<boolean> {
  const { actorId, ...data } = draft;
  const { count } = await prisma.orderDraft.updateMany({
    where: { id, ...scopeWhere(scope) },
    data: { ...data, updatedById: actorId },
  });
  return count > 0;
}

/** Elimina un borrador dentro del alcance. false si ya no existía. */
export async function deleteDraft(
  id: string,
  scope: DraftScope,
): Promise<boolean> {
  const { count } = await prisma.orderDraft.deleteMany({
    where: { id, ...scopeWhere(scope) },
  });
  return count > 0;
}

/** Nombre del tipo de equipo, para el resumen del listado. */
export function findEquipmentTypeName(id: string) {
  return prisma.equipmentType.findUnique({
    where: { id },
    select: { name: true },
  });
}

/** Sucursal activa con ese id (la que elige el administrador general). */
export function findActiveBranchId(id: string) {
  return prisma.branch.findFirst({
    where: { id, isActive: true },
    select: { id: true },
  });
}

/** Orden entregada de un reingreso, con su cliente y equipo para el resumen. */
export function findReentryOriginal(id: string) {
  return prisma.serviceOrder.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      brand: true,
      model: true,
      equipmentType: { select: { name: true } },
      customer: { select: { name: true, documentNumber: true } },
    },
  });
}
