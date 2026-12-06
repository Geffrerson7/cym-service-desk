import { prisma } from "@/db/prisma";
import type { QuoteItemType } from "@/generated/prisma/enums";

/** Datos de la orden que necesita la cotización para sus reglas y permisos. */
export function findOrderForQuote(orderId: string) {
  return prisma.serviceOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      branchId: true,
      technicianId: true,
      status: true,
      originalOrderId: true,
    },
  });
}

/** Cotización más reciente de la orden (la vigente), o null si no tiene. */
export function findLatestQuote(orderId: string) {
  return prisma.quote.findFirst({
    where: { orderId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      partsOnly: true,
      response: true,
      respondedAt: true,
      createdAt: true,
      createdBy: { select: { name: true } },
      items: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: {
          id: true,
          type: true,
          description: true,
          options: {
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
            select: {
              id: true,
              description: true,
              price: true,
              isRecommended: true,
              isSelected: true,
            },
          },
        },
      },
    },
  });
}

export type QuoteLineData = {
  type: QuoteItemType;
  description: string;
  options: {
    description: string | null;
    /** Texto de Decimal(10, 2), por ejemplo "35.00". */
    price: string;
    isRecommended: boolean;
  }[];
};

function itemsCreate(items: QuoteLineData[]) {
  return items.map((item, index) => ({
    type: item.type,
    description: item.description,
    sortOrder: index,
    options: {
      create: item.options.map((option, optionIndex) => ({
        description: option.description,
        price: option.price,
        isRecommended: option.isRecommended,
        sortOrder: optionIndex,
      })),
    },
  }));
}

export type SaveQuoteOutcome = "ok" | "changed";

/**
 * Registra una cotización nueva o reemplaza las líneas de la pendiente, y
 * escribe el historial en la misma transacción. Solo si la orden sigue en el
 * estado esperado y su cotización vigente es la que se leyó
 * (`expectedLatestQuoteId`); si no, devuelve "changed" sin escribir nada.
 */
export function saveQuote(data: {
  orderId: string;
  actorId: string;
  expectedStatus: "ESPERANDO_APROBACION";
  expectedLatestQuoteId: string | null;
  /** Id de la cotización pendiente que se corrige; null = nueva. */
  replaceQuoteId: string | null;
  partsOnly: boolean;
  items: QuoteLineData[];
  detail: string;
}): Promise<SaveQuoteOutcome> {
  return prisma.$transaction(async (tx) => {
    // Bloquea la fila de la orden: dos guardados a la vez se ordenan aquí.
    const { count } = await tx.serviceOrder.updateMany({
      where: { id: data.orderId, status: data.expectedStatus },
      data: { updatedAt: new Date() },
    });
    if (count === 0) return "changed";

    const latest = await tx.quote.findFirst({
      where: { orderId: data.orderId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, response: true },
    });
    if ((latest?.id ?? null) !== data.expectedLatestQuoteId) return "changed";

    if (data.replaceQuoteId) {
      if (latest?.id !== data.replaceQuoteId || latest.response !== "PENDING") {
        return "changed";
      }
      await tx.quoteItem.deleteMany({
        where: { quoteId: data.replaceQuoteId },
      });
      await tx.quote.update({
        where: { id: data.replaceQuoteId },
        data: { items: { create: itemsCreate(data.items) } },
      });
    } else {
      await tx.quote.create({
        data: {
          orderId: data.orderId,
          createdById: data.actorId,
          partsOnly: data.partsOnly,
          items: { create: itemsCreate(data.items) },
        },
      });
    }

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: data.replaceQuoteId ? "QUOTE_UPDATED" : "QUOTE_CREATED",
        actorId: data.actorId,
        detail: data.detail,
      },
    });
    return "ok";
  });
}
