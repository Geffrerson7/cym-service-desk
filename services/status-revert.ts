// Deshacer el último cambio de estado (solo ADMIN_GENERAL). Decisión del
// cliente posterior a docs/: es una corrección auditada, fuera de la tabla de
// transiciones del cuadro (services/order-state-machine.ts), que no cambia.

import type { OrderEventType, OrderStatus } from "@/generated/prisma/enums";

export type StatusEvent = {
  type: OrderEventType;
  toStatus: OrderStatus | null;
};

/**
 * Estado al que vuelve la orden si se deshace su último cambio, según el
 * historial en orden cronológico: cada cambio de estado se apila y cada
 * retroceso quita el último. null si no hay nada que deshacer (la orden está
 * en su estado inicial) o si el historial no coincide con el estado actual.
 */
export function previousStatus(
  events: readonly StatusEvent[],
  current: OrderStatus,
): OrderStatus | null {
  const path: OrderStatus[] = [];
  for (const event of events) {
    switch (event.type) {
      case "CREATED":
      case "STATUS_CHANGED":
      case "DELIVERED":
      case "STA_RESOLVED":
        if (event.toStatus) path.push(event.toStatus);
        break;
      case "STATUS_REVERTED":
        path.pop();
        break;
      default:
        break;
    }
  }
  if (path.at(-1) !== current) return null;
  return path.at(-2) ?? null;
}

/** Datos que guardó el paso que se deshace, según el estado al que se vuelve. */
export type RevertCleanup = {
  technicianId?: null;
  purchaseReceipt?: null;
  purchaseDate?: null;
  warrantyMonths?: null;
  warrantyException?: false;
  warrantyCause?: null;
  warrantyCauseReason?: null;
  staName?: null;
  staSentAt?: null;
  staResolution?: null;
  staReturnedAt?: null;
  staQuoteAmount?: null;
  staQuoteResponse?: null | "PENDING";
  staQuoteRespondedAt?: null;
};

/**
 * Qué se limpia al volver a cada estado, para que al repetir el paso se
 * registre de nuevo (el historial conserva todo):
 * - INGRESADO: el técnico (asignarlo pasó la orden a diagnóstico).
 * - INGRESADO_GARANTIA: los datos de compra y la excepción (HU-16).
 * - EVALUACION_GARANTIA: la causa de la falla (clasificación, HU-17) y, si
 *   se registró, el envío a la marca (HU-18).
 * - ENVIADO_A_STA: la respuesta de la marca y la fecha de retorno (HU-19) o
 *   la cotización externa (HU-28).
 * - ESPERANDO_APROB_STA: la respuesta del cliente a la cotización de la marca,
 *   que vuelve a quedar pendiente para que el cliente responda de nuevo.
 */
export function revertCleanup(target: OrderStatus): {
  data: RevertCleanup;
  /** Texto para el modal y el historial; null si no se limpia nada. */
  effect: string | null;
} {
  switch (target) {
    case "INGRESADO":
      return {
        data: { technicianId: null },
        effect: "Se quita el técnico asignado.",
      };
    case "INGRESADO_GARANTIA":
      return {
        data: {
          purchaseReceipt: null,
          purchaseDate: null,
          warrantyMonths: null,
          warrantyException: false,
        },
        effect: "Se borran los datos de compra de la garantía.",
      };
    case "EVALUACION_GARANTIA":
      return {
        data: {
          warrantyCause: null,
          warrantyCauseReason: null,
          staName: null,
          staSentAt: null,
        },
        effect:
          "Se borran la clasificación de la causa de la falla y, si se registró, el envío a la marca.",
      };
    case "ENVIADO_A_STA":
      return {
        data: {
          staResolution: null,
          staReturnedAt: null,
          staQuoteAmount: null,
          staQuoteResponse: null,
          staQuoteRespondedAt: null,
        },
        effect:
          "Se borran la respuesta de la marca y la fecha de retorno o, si la hubo, la cotización externa.",
      };
    case "ESPERANDO_APROB_STA":
      return {
        data: { staQuoteResponse: "PENDING", staQuoteRespondedAt: null },
        effect:
          "Se borra la respuesta del cliente a la cotización de la marca: podrá responder de nuevo desde su consulta.",
      };
    default:
      return { data: {}, effect: null };
  }
}

export const SETTLEMENT_REVERT_EFFECT =
  "Se borra la liquidación registrada (lo ejecutado o el trabajo de descarte), si la hay.";

/**
 * Deshacer el paso a LISTO_PARA_ENTREGA borra la liquidación (HU-31): lo
 * ejecutado o el trabajo de descarte se registran de nuevo al repetir el paso.
 */
export function clearsSettlement(from: OrderStatus): boolean {
  return from === "LISTO_PARA_ENTREGA";
}

/** Efecto completo de deshacer, para el modal y el historial. */
export function revertEffect(
  from: OrderStatus,
  target: OrderStatus,
): string | null {
  return (
    [
      revertCleanup(target).effect,
      clearsSettlement(from) ? SETTLEMENT_REVERT_EFFECT : null,
    ]
      .filter(Boolean)
      .join(" ") || null
  );
}
