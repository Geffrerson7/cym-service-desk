import { prisma } from "@/db/prisma";
import type { OrderStatus } from "@/generated/prisma/enums";

/** Alcance del panel: una sucursal o todas (undefined). */
export type DashboardScope = { branchId?: string };

/** Órdenes activas (no finalizadas) de cada estado. */
export function countActiveByStatus(
  scope: DashboardScope,
  finalStatuses: readonly OrderStatus[],
) {
  return prisma.serviceOrder.groupBy({
    by: ["status"],
    where: {
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
      status: { notIn: [...finalStatuses] },
    },
    _count: { _all: true },
  });
}

/**
 * Órdenes activas con su último cambio de estado (el evento más reciente que
 * fijó un estado), para saber cuánto tiempo llevan sin moverse.
 */
export function findActiveWithLastStatusChange(
  scope: DashboardScope,
  finalStatuses: readonly OrderStatus[],
) {
  return prisma.serviceOrder.findMany({
    where: {
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
      status: { notIn: [...finalStatuses] },
    },
    select: {
      id: true,
      number: true,
      status: true,
      receivedAt: true,
      branch: { select: { name: true } },
      events: {
        where: { toStatus: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });
}

/** Cobros registrados desde una fecha, en la sucursal donde se cobró. */
export function findPaymentsSince(scope: DashboardScope, since: Date) {
  return prisma.serviceOrder.findMany({
    where: {
      ...(scope.branchId ? { paidBranchId: scope.branchId } : {}),
      paidAt: { gte: since },
      paidAmount: { not: null },
    },
    select: {
      paidAt: true,
      paidAmount: true,
      paymentMethod: true,
      paidBranch: { select: { id: true, name: true } },
    },
  });
}

/** Fechas de ingreso desde una fecha. */
export function findReceivedSince(scope: DashboardScope, since: Date) {
  return prisma.serviceOrder.findMany({
    where: {
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
      receivedAt: { gte: since },
    },
    select: { receivedAt: true },
  });
}

/** Fechas de entrega desde una fecha. */
export function findDeliveredSince(scope: DashboardScope, since: Date) {
  return prisma.serviceOrder.findMany({
    where: {
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
      deliveredAt: { gte: since },
    },
    select: { deliveredAt: true },
  });
}
