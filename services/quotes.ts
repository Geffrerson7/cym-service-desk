// Cotización interna de la orden (HU-26, punto 20 de docs/prompt-1.md).
// Decisión del cliente posterior a docs/: la registran el ADMIN_SUCURSAL de la
// sucursal de la orden o el ADMIN_GENERAL (no el técnico, que solo la ve).
// Se registra con la orden en ESPERANDO_APROBACION y se puede corregir
// mientras el cliente no responda (HU-27).

import type { QuoteItemType, QuoteResponse } from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { centsToDecimalString, decimalToCents, formatPEN } from "@/lib/money";
import { quoteTotalCents, quoteTotalWithChoices } from "@/lib/quote";
import type { QuoteFormValues, QuoteInput } from "@/lib/schemas/quote";
import * as quoteRepository from "@/repositories/quote-repository";
import type { SessionUser } from "@/services/auth";
import {
  canViewOrder,
  checkOrderAdminMutation,
} from "@/services/authorization";

export const QUOTE_NOT_WAITING =
  "Solo se registra la cotización cuando la orden está en Esperando aprobación.";
export const QUOTE_PARTS_ONLY =
  "En un reingreso por garantía de servicio, la cotización es solo de repuestos.";
export const QUOTE_CHANGED =
  "La orden o su cotización cambiaron mientras editabas. Recarga la página e inténtalo de nuevo.";
const ORDER_NOT_FOUND = "La orden no existe.";

export type QuoteOptionView = {
  id: string;
  description: string | null;
  priceCents: number;
  isRecommended: boolean;
  isSelected: boolean;
};

export type QuoteView = {
  response: QuoteResponse;
  respondedAt: Date | null;
  createdAt: Date;
  createdByName: string;
  partsOnly: boolean;
  items: {
    id: string;
    type: QuoteItemType;
    description: string;
    options: QuoteOptionView[];
  }[];
  /** Con la opción recomendada de cada repuesto (HU-26, criterio 3). */
  totalCents: number;
  /** Con las opciones que eligió el cliente; null si no la aprobó (HU-27). */
  approvedTotalCents: number | null;
};

export type OrderQuote = {
  /** Cotización vigente (la más reciente); null si aún no hay. */
  quote: QuoteView | null;
  /** Reingreso por garantía de servicio: solo repuestos (punto 22). */
  partsOnly: boolean;
  /** Registrar o corregir (DEMO lo ve deshabilitado). */
  showEditor: boolean;
  canEdit: boolean;
  /** Valores para precargar la corrección de una cotización pendiente. */
  formValues: QuoteFormValues | null;
};

type OrderForQuote = NonNullable<
  Awaited<ReturnType<typeof quoteRepository.findOrderForQuote>>
>;
export type StoredQuote = NonNullable<
  Awaited<ReturnType<typeof quoteRepository.findLatestQuote>>
>;

export function toQuoteView(quote: StoredQuote): QuoteView {
  const items = quote.items.map((item) => ({
    id: item.id,
    type: item.type,
    description: item.description,
    options: item.options.map((option) => ({
      id: option.id,
      description: option.description,
      priceCents: decimalToCents(option.price),
      isRecommended: option.isRecommended,
      isSelected: option.isSelected,
    })),
  }));
  return {
    response: quote.response,
    respondedAt: quote.respondedAt,
    createdAt: quote.createdAt,
    createdByName: quote.createdBy.name,
    partsOnly: quote.partsOnly,
    items,
    totalCents: quoteTotalCents(items),
    approvedTotalCents:
      quote.response === "APPROVED"
        ? quoteTotalWithChoices(
            items,
            new Set(
              items.flatMap((item) =>
                item.options
                  .filter((option) => option.isSelected)
                  .map((option) => option.id),
              ),
            ),
          )
        : null,
  };
}

/** Valores del formulario a partir de la cotización guardada. */
function toFormValues(view: QuoteView): QuoteFormValues {
  return {
    items: view.items.map((item) =>
      item.type === "SERVICE"
        ? {
            type: "SERVICE",
            description: item.description,
            price: centsToDecimalString(item.options[0]?.priceCents ?? 0),
          }
        : {
            type: "PART",
            description: item.description,
            options: item.options.map((option) => ({
              description: option.description ?? "",
              price: centsToDecimalString(option.priceCents),
            })),
            recommendedIndex: Math.max(
              0,
              item.options.findIndex((option) => option.isRecommended),
            ),
          },
    ),
  };
}

function checkQuoteMutation(
  user: SessionUser,
  order: OrderForQuote,
): string | null {
  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return denied;
  if (order.status !== "ESPERANDO_APROBACION") return QUOTE_NOT_WAITING;
  return null;
}

/**
 * Cotización de la orden para el detalle. null si el usuario no puede ver la
 * orden o si no hay nada que mostrar (sin cotización y fuera de
 * ESPERANDO_APROBACION).
 */
export async function getOrderQuote(
  user: SessionUser,
  orderId: string,
): Promise<OrderQuote | null> {
  const order = await quoteRepository.findOrderForQuote(orderId);
  if (!order || !canViewOrder(user, order)) return null;

  const stored = await quoteRepository.findLatestQuote(orderId);
  const waiting = order.status === "ESPERANDO_APROBACION";
  if (!stored && !waiting) return null;

  const quote = stored ? toQuoteView(stored) : null;
  const canEdit = checkQuoteMutation(user, order) === null;
  const editorAllowed = waiting && (canEdit || user.role === "DEMO");
  return {
    quote,
    partsOnly: order.originalOrderId !== null,
    showEditor: editorAllowed,
    canEdit: waiting && canEdit,
    formValues:
      quote && quote.response === "PENDING" ? toFormValues(quote) : null,
  };
}

/** Texto del historial: cada línea con sus opciones y el total. */
export function describeQuote(input: QuoteInput): string {
  const lines = input.items.map((item) => {
    if (item.type === "SERVICE") {
      const price = item.options[0]?.priceCents ?? 0;
      return `Servicio: ${item.description} — ${formatPEN(price)}`;
    }
    const options = item.options.map((option) => {
      const name = option.description ? `${option.description} ` : "";
      const mark =
        item.options.length > 1 && option.isRecommended ? " (recomendada)" : "";
      return `${name}${formatPEN(option.priceCents)}${mark}`;
    });
    return `Repuesto: ${item.description} — ${options.join(", ")}`;
  });
  lines.push(`Total: ${formatPEN(quoteTotalCents(input.items))}`);
  return lines.join(" / ");
}

/**
 * Registra la cotización o corrige la pendiente (HU-26). Una cotización ya
 * aprobada o rechazada no se toca: si la orden vuelve a esperar aprobación,
 * se registra una nueva.
 */
export async function saveQuote(
  user: SessionUser,
  orderId: string,
  input: QuoteInput,
): Promise<ActionResult<null>> {
  const order = await quoteRepository.findOrderForQuote(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  // Solo el admin de la sucursal de la orden o el ADMIN_GENERAL; DEMO lee.
  const denied = checkQuoteMutation(user, order);
  if (denied) return fail(denied);

  const partsOnly = order.originalOrderId !== null;
  if (partsOnly && input.items.some((item) => item.type === "SERVICE")) {
    return fail(QUOTE_PARTS_ONLY);
  }

  const latest = await quoteRepository.findLatestQuote(orderId);
  const replaceQuoteId =
    latest && latest.response === "PENDING" ? latest.id : null;

  const outcome = await quoteRepository.saveQuote({
    orderId,
    actorId: user.id,
    expectedStatus: "ESPERANDO_APROBACION",
    expectedLatestQuoteId: latest?.id ?? null,
    replaceQuoteId,
    partsOnly,
    items: input.items.map((item) => ({
      type: item.type,
      description: item.description,
      options: item.options.map((option) => ({
        description: option.description,
        price: centsToDecimalString(option.priceCents),
        isRecommended: option.isRecommended,
      })),
    })),
    detail: describeQuote(input),
  });
  if (outcome === "changed") return fail(QUOTE_CHANGED);
  return ok(null);
}
