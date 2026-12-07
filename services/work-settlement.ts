// Liquidación del trabajo (HU-31): lo que el técnico ejecutó al terminar la
// reparación, o el trabajo de descarte de una orden sin solución o con la
// cotización rechazada. Y lo que se cobra (HU-32): el caso y el cálculo
// están en services/settlement.ts; aquí se arman con los datos de la orden.

import type {
  OrderStatus,
  QuoteItemType,
  SettlementItemType,
} from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { centsToDecimalString, decimalToCents, formatPEN } from "@/lib/money";
import type {
  DiscardWorkInput,
  FinishWorkInput,
} from "@/lib/schemas/settlement";
import * as settlementRepository from "@/repositories/settlement-repository";
import type { SessionUser } from "@/services/auth";
import {
  canViewOrder,
  checkOrderAdminMutation,
  DEMO_READ_ONLY,
  FORBIDDEN,
} from "@/services/authorization";
import { resolveTransition } from "@/services/order-state-machine";
import { getGlobalTariffs } from "@/services/settings";
import {
  calculateSettlement,
  resolveOrderTariffs,
  SETTLEMENT_CASE_LABELS,
  type SettlementLine,
  settlementCaseFor,
} from "@/services/settlement";

const ORDER_NOT_FOUND = "La orden no existe.";
export const NOT_IN_REPAIR =
  "Solo se registra el trabajo terminado de una orden en reparación.";
export const SETTLEMENT_CHANGED =
  "La orden cambió mientras registrabas el trabajo. Recarga la página e inténtalo de nuevo.";
export const INVALID_EXECUTED_OPTION =
  "Marca solo los servicios y repuestos que aprobó el cliente.";
export const DISCARD_NOT_ALLOWED =
  "El trabajo de descarte solo se registra en una orden sin solución o con la cotización rechazada, antes de entregarla.";
export const DISCARD_UNCHANGED = "No cambiaste el trabajo de descarte.";
export const NO_DISCARD_TO_REMOVE = "Esta orden no tiene trabajo de descarte.";

/**
 * Cómo llegó la orden a LISTO_PARA_ENTREGA cuando admite trabajo de descarte:
 * "Sin solución" desde el diagnóstico o la cotización rechazada.
 */
const DISCARD_FROM: ReadonlySet<OrderStatus> = new Set([
  "EN_DIAGNOSTICO",
  "ESPERANDO_APROBACION",
]);

const LINE_TYPE_LABELS: Record<SettlementItemType, string> = {
  SERVICE: "Servicio",
  PART: "Repuesto",
  DISCARD: "Trabajo de descarte",
};

type SettlementOrder = NonNullable<
  Awaited<ReturnType<typeof settlementRepository.findOrderForSettlement>>
>;

/** Solo el técnico asignado registra lo que hizo; DEMO nunca. */
function checkAssignedTechnician(
  user: SessionUser,
  order: { technicianId: string | null },
): string | null {
  if (user.role === "DEMO") return DEMO_READ_ONLY;
  if (user.role !== "TECNICO" || order.technicianId !== user.id) {
    return FORBIDDEN;
  }
  return null;
}

/** Opciones aprobadas de la cotización vigente; null si no está aprobada. */
function approvedOptions(order: SettlementOrder) {
  const quote = order.quotes[0];
  if (quote?.response !== "APPROVED") return null;
  return quote.items.flatMap((item) =>
    item.options
      .filter((option) => option.isSelected)
      .map((option) => ({
        optionId: option.id,
        type: item.type,
        description: option.description
          ? `${item.description} (${option.description})`
          : item.description,
        priceCents: decimalToCents(option.price),
      })),
  );
}

/** Trabajo de descarte: sin solución o cotización rechazada, sin entregar. */
function acceptsDiscard(order: SettlementOrder): boolean {
  const from = order.events[0]?.fromStatus;
  return (
    order.status === "LISTO_PARA_ENTREGA" &&
    from !== undefined &&
    from !== null &&
    DISCARD_FROM.has(from) &&
    // Un reingreso por garantía de servicio no cobra mano de obra (punto 22).
    order.originalOrderId === null
  );
}

function describeLine(line: {
  type: SettlementItemType | QuoteItemType;
  description: string;
  priceCents: number;
}): string {
  return `${LINE_TYPE_LABELS[line.type]}: ${line.description} (${formatPEN(line.priceCents)})`;
}

// ── Trabajo terminado ──────────────────────────────────────────

export type FinishWorkForm =
  /** Con cotización aprobada: las opciones aprobadas para marcar (criterio 1). */
  | {
      mode: "QUOTE";
      items: {
        optionId: string;
        type: QuoteItemType;
        description: string;
        priceCents: number;
      }[];
    }
  /** Servicio directo: el técnico agrega cada línea (criterio 2). */
  | { mode: "DIRECT" };

/** Datos del formulario "Trabajo terminado" para el técnico asignado. */
export async function getFinishWorkForm(
  user: SessionUser,
  orderId: string,
): Promise<ActionResult<FinishWorkForm>> {
  const order = await settlementRepository.findOrderForSettlement(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkAssignedTechnician(user, order);
  if (denied) return fail(denied);
  if (order.status !== "EN_REPARACION") return fail(NOT_IN_REPAIR);

  const options = approvedOptions(order);
  return ok(options ? { mode: "QUOTE", items: options } : { mode: "DIRECT" });
}

/**
 * "Trabajo terminado" (HU-31): el técnico asignado pasa la orden de
 * EN_REPARACION a LISTO_PARA_ENTREGA y registra lo ejecutado. Con cotización
 * aprobada, solo puede marcar opciones que aprobó el cliente, con su precio
 * aprobado (criterio 1); sin cotización, escribe cada servicio o repuesto con
 * su precio (criterio 2). Siempre al menos una línea. Queda en el historial
 * con el técnico (criterio 5).
 */
export async function finishWork(
  user: SessionUser,
  orderId: string,
  input: FinishWorkInput,
): Promise<ActionResult<{ status: OrderStatus }>> {
  const order = await settlementRepository.findOrderForSettlement(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkAssignedTechnician(user, order);
  if (denied) return fail(denied);
  if (order.status !== "EN_REPARACION") return fail(NOT_IN_REPAIR);

  const transition = resolveTransition(order.status, "FINISH_WORK", "TECNICO");
  if (!transition.ok) return fail(NOT_IN_REPAIR);

  const options = approvedOptions(order);
  // El modo lo decide la orden, no el navegador.
  if ((options !== null) !== (input.mode === "QUOTE")) {
    return fail(SETTLEMENT_CHANGED);
  }

  // Lo ejecutado, con el precio en céntimos para el historial.
  let executedLines: {
    type: "SERVICE" | "PART";
    description: string;
    priceCents: number;
    quoteOptionId: string | null;
  }[];
  if (input.mode === "QUOTE" && options) {
    const executed = new Set(input.executedOptionIds);
    if (
      executed.size !== input.executedOptionIds.length ||
      [...executed].some(
        (id) => !options.some((option) => option.optionId === id),
      )
    ) {
      return fail(INVALID_EXECUTED_OPTION);
    }
    executedLines = options
      .filter((option) => executed.has(option.optionId))
      .map((option) => ({
        type: option.type,
        description: option.description,
        priceCents: option.priceCents,
        quoteOptionId: option.optionId,
      }));
  } else if (input.mode === "DIRECT") {
    executedLines = input.lines.map((line) => ({
      type: line.type,
      description: line.description,
      priceCents: line.price,
      quoteOptionId: null,
    }));
  } else {
    return fail(SETTLEMENT_CHANGED);
  }

  const saved = await settlementRepository.finishWork({
    orderId,
    actorId: user.id,
    fromStatus: order.status,
    toStatus: transition.to,
    lines: executedLines.map((line) => ({
      type: line.type,
      description: line.description,
      price: centsToDecimalString(line.priceCents),
      quoteOptionId: line.quoteOptionId,
    })),
    statusDetail: `Trabajo terminado: ${input.detail}`,
    settlementDetail: `Liquidación registrada. ${executedLines.map(describeLine).join("; ")}.`,
  });
  if (!saved) return fail(SETTLEMENT_CHANGED);
  return ok({ status: transition.to });
}

// ── Trabajo de descarte ────────────────────────────────────────

/**
 * Registra, corrige o quita (input null) el trabajo de descarte (HU-31,
 * criterio 3), en una orden sin solución o con la cotización rechazada que
 * todavía no se entrega. Lo hace el ADMIN_SUCURSAL de la sucursal de la orden
 * o el ADMIN_GENERAL (decisión del cliente posterior a docs/: así el total
 * que cobra la caja no cambia por otra persona mientras entrega); DEMO nunca.
 * Es una sola línea con precio mayor a S/ 0; cada cambio queda en el historial.
 */
export async function saveDiscardWork(
  user: SessionUser,
  orderId: string,
  input: DiscardWorkInput | null,
): Promise<ActionResult<null>> {
  const order = await settlementRepository.findOrderForSettlement(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);
  if (!acceptsDiscard(order)) return fail(DISCARD_NOT_ALLOWED);

  const previous = order.settlementItems.find(
    (item) => item.type === "DISCARD",
  );
  const before = previous
    ? describeLine({
        type: "DISCARD",
        description: previous.description,
        priceCents: decimalToCents(previous.price),
      })
    : null;

  let detail: string;
  if (!input) {
    if (!before) return fail(NO_DISCARD_TO_REMOVE);
    detail = `Se quitó el trabajo de descarte. Antes: ${before}.`;
  } else {
    const after = describeLine({
      type: "DISCARD",
      description: input.description,
      priceCents: input.price,
    });
    if (after === before) return fail(DISCARD_UNCHANGED);
    detail = before
      ? `Trabajo de descarte corregido. ${after}. Antes: ${before}.`
      : `${after}.`;
  }

  const saved = await settlementRepository.saveDiscardWork({
    orderId,
    actorId: user.id,
    expectedStatus: order.status,
    discard: input
      ? {
          description: input.description,
          price: centsToDecimalString(input.price),
        }
      : null,
    detail,
  });
  if (!saved) return fail(SETTLEMENT_CHANGED);
  return ok(null);
}

// ── Detalle de la orden ────────────────────────────────────────

export type OrderSettlementView = {
  /** Servicios y repuestos ejecutados, o el trabajo de descarte (criterio 5). */
  lines: {
    type: SettlementItemType;
    typeLabel: string;
    description: string;
    priceCents: number;
    createdByName: string;
    createdAt: Date;
  }[];
  /** Trabajo de descarte para precargar la corrección; null si no hay. */
  discard: { description: string; price: string } | null;
  /** Registrar o corregir el descarte: los administradores (DEMO lo ve deshabilitado). */
  showDiscard: boolean;
  canEditDiscard: boolean;
};

/**
 * Liquidación registrada para el detalle de la orden (HU-31, criterio 5).
 * null si el usuario no puede ver la orden o si no hay nada que mostrar.
 */
export async function getOrderSettlement(
  user: SessionUser,
  orderId: string,
): Promise<OrderSettlementView | null> {
  const order = await settlementRepository.findOrderForSettlement(orderId);
  if (!order || !canViewOrder(user, order)) return null;

  const canMutate = checkOrderAdminMutation(user, order.branchId) === null;
  const showDiscard =
    acceptsDiscard(order) && (canMutate || user.role === "DEMO");
  const canEditDiscard = acceptsDiscard(order) && canMutate;
  if (order.settlementItems.length === 0 && !showDiscard) return null;

  const discard = order.settlementItems.find((item) => item.type === "DISCARD");
  return {
    lines: order.settlementItems.map((item) => ({
      type: item.type,
      typeLabel: LINE_TYPE_LABELS[item.type],
      description: item.description,
      priceCents: decimalToCents(item.price),
      createdByName: item.createdBy.name,
      createdAt: item.createdAt,
    })),
    discard: discard
      ? {
          description: discard.description,
          price: centsToDecimalString(decimalToCents(discard.price)),
        }
      : null,
    showDiscard,
    canEditDiscard,
  };
}

// ── Lo que se cobra (HU-32) ────────────────────────────────────

export type OrderCharges =
  /** Caso, concepto por concepto y total (criterio 5). */
  | {
      status: "ready";
      caseLabel: string;
      lines: SettlementLine[];
      totalCents: number;
    }
  /** Lista, pero sin lo que registra el técnico (orden anterior a la HU-31). */
  | { status: "missing" };

/**
 * Lo que se cobra al entregar, según cómo terminó la orden y con sus tarifas
 * (la global o el ajuste de la orden). null si todavía no está lista.
 */
async function chargesFor(
  order: SettlementOrder,
): Promise<OrderCharges | null> {
  const settlementCase = settlementCaseFor({
    status: order.status,
    isReentry: order.originalOrderId !== null,
    readyFrom: order.events[0]?.fromStatus ?? null,
    staResolution: order.staResolution,
    staQuote:
      order.staQuoteAmount && order.staQuoteResponse
        ? {
            amountCents: decimalToCents(order.staQuoteAmount),
            response: order.staQuoteResponse,
          }
        : null,
    items: order.settlementItems.map((item) => ({
      type: item.type,
      description: item.description,
      amountCents: decimalToCents(item.price),
    })),
  });
  if (!settlementCase) {
    const ready =
      order.status === "LISTO_PARA_ENTREGA" ||
      order.status === "LISTO_ENTREGA_GARANTIA" ||
      order.status === "ENTREGADO";
    return ready ? { status: "missing" } : null;
  }

  const tariffs = resolveOrderTariffs(await getGlobalTariffs(), {
    diagnosisFeeCents:
      order.diagnosisFeeOverride !== null
        ? decimalToCents(order.diagnosisFeeOverride)
        : null,
    managementFeeCents:
      order.managementFeeOverride !== null
        ? decimalToCents(order.managementFeeOverride)
        : null,
  });
  const settlement = calculateSettlement(settlementCase, tariffs);
  return {
    status: "ready",
    caseLabel: SETTLEMENT_CASE_LABELS[settlementCase.kind],
    lines: settlement.lines,
    totalCents: settlement.totalCents,
  };
}

/**
 * Liquidación de la orden para el detalle (HU-32): para los administradores
 * que pueden verla (y DEMO). El técnico ve lo que registró, no el cobro.
 * null si no corresponde mostrarla.
 */
export async function getOrderCharges(
  user: SessionUser,
  orderId: string,
): Promise<OrderCharges | null> {
  if (user.role === "TECNICO") return null;
  const order = await settlementRepository.findOrderForSettlement(orderId);
  if (!order || !canViewOrder(user, order)) return null;
  return chargesFor(order);
}

/**
 * Total a pagar que ve el cliente en su consulta (HU-32, criterio 5). Solo
 * lo usa services/tracking.ts después de verificar el acceso del cliente.
 * null si no hay un total que mostrar.
 */
export async function getAmountDueForTracking(
  orderId: string,
): Promise<number | null> {
  const order = await settlementRepository.findOrderForSettlement(orderId);
  if (!order) return null;
  const charges = await chargesFor(order);
  return charges?.status === "ready" ? charges.totalCents : null;
}

/**
 * Liquidación para registrar el cobro al entregar (HU-33). Solo la usa
 * services/orders.ts después de comprobar los permisos de la entrega.
 */
export async function getChargesForDelivery(
  orderId: string,
): Promise<OrderCharges | null> {
  const order = await settlementRepository.findOrderForSettlement(orderId);
  return order ? chargesFor(order) : null;
}
