import { prisma } from "@/db/prisma";
import type { OrderStatus, SettlementItemType } from "@/generated/prisma/enums";

/**
 * Lo que se necesita para registrar la liquidación (HU-31): el estado y el
 * técnico de la orden, la cotización vigente con sus opciones, cómo llegó a
 * LISTO_PARA_ENTREGA y las líneas ya registradas.
 */
export function findOrderForSettlement(orderId: string) {
  return prisma.serviceOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      number: true,
      status: true,
      branchId: true,
      technicianId: true,
      originalOrderId: true,
      // Cómo terminó en la marca y las tarifas propias (HU-32).
      staResolution: true,
      staQuoteAmount: true,
      staQuoteResponse: true,
      diagnosisFeeOverride: true,
      managementFeeOverride: true,
      quotes: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          response: true,
          items: {
            orderBy: { sortOrder: "asc" },
            select: {
              type: true,
              description: true,
              options: {
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  description: true,
                  price: true,
                  isSelected: true,
                },
              },
            },
          },
        },
      },
      events: {
        where: { type: "STATUS_CHANGED", toStatus: "LISTO_PARA_ENTREGA" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { fromStatus: true },
      },
      settlementItems: {
        orderBy: { createdAt: "asc" },
        select: {
          type: true,
          description: true,
          price: true,
          createdAt: true,
          createdBy: { select: { name: true } },
        },
      },
    },
  });
}

export type NewSettlementLine = {
  type: SettlementItemType;
  description: string;
  /** Monto en soles como texto decimal ("120.00"). */
  price: string;
  /** Opción aprobada de la cotización de la que viene; null si no. */
  quoteOptionId: string | null;
};

/**
 * "Trabajo terminado" con la liquidación (HU-31), solo si la orden sigue en
 * EN_REPARACION con el mismo técnico: cambia el estado y guarda las líneas
 * ejecutadas. El cambio de estado y la liquidación quedan en el historial con
 * el técnico, en la misma transacción. false si la orden cambió.
 */
export function finishWork(data: {
  orderId: string;
  actorId: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  lines: NewSettlementLine[];
  statusDetail: string;
  settlementDetail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: data.fromStatus,
        technicianId: data.actorId,
      },
      data: { status: data.toStatus },
    });
    if (count === 0) return false;

    await tx.settlementItem.createMany({
      data: data.lines.map((line) => ({
        ...line,
        orderId: data.orderId,
        createdById: data.actorId,
      })),
    });
    const now = Date.now();
    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STATUS_CHANGED",
        actorId: data.actorId,
        fromStatus: data.fromStatus,
        toStatus: data.toStatus,
        detail: data.statusDetail,
        createdAt: new Date(now),
      },
    });
    // Un milisegundo después, para que el historial quede en orden.
    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "SETTLEMENT_RECORDED",
        actorId: data.actorId,
        detail: data.settlementDetail,
        createdAt: new Date(now + 1),
      },
    });
    return true;
  });
}

/**
 * Registra, corrige o quita el trabajo de descarte (HU-31, criterio 3), solo
 * si la orden sigue en el estado esperado con el mismo técnico. Es una sola
 * línea: reemplaza la anterior. El cambio queda en el historial. false si la
 * orden cambió.
 */
export function saveDiscardWork(data: {
  orderId: string;
  actorId: string;
  expectedStatus: OrderStatus;
  discard: { description: string; price: string } | null;
  detail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    // El UPDATE bloquea la fila: dos correcciones a la vez no dejan dos líneas.
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: data.expectedStatus,
        technicianId: data.actorId,
      },
      data: { updatedAt: new Date() },
    });
    if (count === 0) return false;

    await tx.settlementItem.deleteMany({
      where: { orderId: data.orderId, type: "DISCARD" },
    });
    if (data.discard) {
      await tx.settlementItem.create({
        data: {
          orderId: data.orderId,
          type: "DISCARD",
          description: data.discard.description,
          price: data.discard.price,
          createdById: data.actorId,
        },
      });
    }
    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "SETTLEMENT_RECORDED",
        actorId: data.actorId,
        detail: data.detail,
      },
    });
    return true;
  });
}
