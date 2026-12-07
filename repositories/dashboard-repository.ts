import { prisma } from "@/db/prisma";
import type { OrderStatus } from "@/generated/prisma/enums";

/**
 * Alcance del panel: una sucursal o todas (sin branchId) y, en el panel del
 * técnico (HU-38), solo sus órdenes asignadas.
 */
export type DashboardScope = { branchId?: string; technicianId?: string };

/** Filtro de órdenes según el alcance. */
function scopeWhere(scope: DashboardScope) {
  return {
    ...(scope.branchId ? { branchId: scope.branchId } : {}),
    ...(scope.technicianId ? { technicianId: scope.technicianId } : {}),
  };
}

/** Órdenes activas (no finalizadas) de cada estado. */
export function countActiveByStatus(
  scope: DashboardScope,
  finalStatuses: readonly OrderStatus[],
) {
  return prisma.serviceOrder.groupBy({
    by: ["status"],
    where: {
      ...scopeWhere(scope),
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
      ...scopeWhere(scope),
      status: { notIn: [...finalStatuses] },
    },
    select: {
      id: true,
      number: true,
      status: true,
      receivedAt: true,
      isPriority: true,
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

/**
 * Técnicos activos de una sucursal con sus órdenes activas asignadas y, de
 * ellas, las que tienen prioridad (reingresos por garantía de servicio).
 */
export async function listTechnicianLoad(
  branchId: string,
  finalStatuses: readonly OrderStatus[],
) {
  const active = { status: { notIn: [...finalStatuses] } };
  const [technicians, priority] = await Promise.all([
    prisma.user.findMany({
      where: { role: "TECNICO", isActive: true, branchId },
      select: {
        id: true,
        name: true,
        _count: { select: { assignedOrders: { where: active } } },
      },
    }),
    prisma.serviceOrder.groupBy({
      by: ["technicianId"],
      where: {
        ...active,
        branchId,
        isPriority: true,
        technicianId: { not: null },
      },
      _count: { _all: true },
    }),
  ]);
  const priorityById = new Map(
    priority.map((row) => [row.technicianId, row._count._all]),
  );
  return technicians.map((technician) => ({
    id: technician.id,
    name: technician.name,
    activeOrders: technician._count.assignedOrders,
    priorityOrders: priorityById.get(technician.id) ?? 0,
  }));
}

/**
 * Cuándo un técnico pasó órdenes a LISTO_PARA_ENTREGA (las terminó), desde
 * una fecha (HU-38, criterio 3).
 */
export function findFinishedByTechnicianSince(
  technicianId: string,
  since: Date,
) {
  return prisma.orderEvent.findMany({
    where: {
      type: "STATUS_CHANGED",
      toStatus: "LISTO_PARA_ENTREGA",
      actorId: technicianId,
      createdAt: { gte: since },
    },
    select: { createdAt: true },
  });
}
