// Cotización imprimible (decisión del cliente posterior a docs/): una hoja A4
// que se imprime o se guarda como PDF desde el navegador, sin librerías. La ve
// el personal desde el detalle de la orden y el cliente desde su consulta
// (después de escribir su DNI o RUC). Incluye la cotización de la tienda
// (HU-26) y la cotización externa de la marca (HU-28), con su respuesta.

import type {
  CustomerDocumentType,
  QuoteItemType,
  QuoteResponse,
} from "@/generated/prisma/enums";
import { CUSTOMER_NAME_LABELS } from "@/lib/customer-document";
import { formatPlainDate, toLimaPlainDate } from "@/lib/dates";
import { trackingPath } from "@/lib/order-number";
import { formatSchedule, parseStoredSchedule } from "@/lib/schedule";
import * as orderRepository from "@/repositories/order-repository";
import * as quoteRepository from "@/repositories/quote-repository";
import type { SessionUser } from "@/services/auth";
import { canViewOrder } from "@/services/authorization";
import { toQuoteView } from "@/services/quotes";
import {
  brandQuoteAmounts,
  getTrackingView,
  type PublicBrandQuote,
  type PublicOrder,
  type PublicQuote,
} from "@/services/tracking";

export type QuoteDocumentOption = {
  id: string;
  description: string | null;
  priceCents: number;
  isRecommended: boolean;
  isSelected: boolean;
};

/** Cotización de la tienda (HU-26) tal como se imprime. */
export type StoreQuoteDocument = {
  issuedOn: string;
  response: QuoteResponse;
  respondedOn: string | null;
  items: {
    id: string;
    type: QuoteItemType;
    description: string;
    options: QuoteDocumentOption[];
  }[];
  /** Con la opción recomendada de cada repuesto. */
  totalCents: number;
  /** Con las opciones que eligió el cliente; null si no la aprobó. */
  approvedTotalCents: number | null;
};

/** Cotización externa de la marca (HU-28) tal como se imprime. */
export type BrandQuoteDocument = {
  response: QuoteResponse;
  respondedOn: string | null;
  repairCents: number;
  managementCents: number;
  approveTotalCents: number;
  rejectTotalCents: number;
};

export type QuoteDocument = {
  orderNumber: string;
  equipment: string;
  branch: { name: string; address: string; whatsapp: string; schedule: string };
  /** Solo en la versión del personal: la del cliente no repite sus datos. */
  customer: {
    nameLabel: string;
    name: string;
    documentType: CustomerDocumentType;
    documentNumber: string;
  } | null;
  storeQuote: StoreQuoteDocument | null;
  brandQuote: BrandQuoteDocument | null;
};

/** "Laptop · HP · Pavilion 15" (sin partes vacías). */
function describeEquipment(parts: (string | null | undefined)[]): string {
  return parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" · ");
}

function plainDate(date: Date | null): string | null {
  return date ? formatPlainDate(toLimaPlainDate(date)) : null;
}

// ── Personal ───────────────────────────────────────────────────

export type StaffQuoteDocumentResult =
  | { status: "not_found" }
  | { status: "forbidden" }
  | {
      status: "ok";
      orderId: string;
      document: QuoteDocument;
      /** Enlace de seguimiento para el QR; null para el técnico (no lo recibe). */
      trackingPath: string | null;
    };

/**
 * Cotización imprimible para el personal que puede ver la orden. Muestra la
 * cotización vigente de la tienda y la de la marca aunque estén pendientes.
 */
export async function getStaffQuoteDocument(
  user: SessionUser,
  orderId: string,
): Promise<StaffQuoteDocumentResult> {
  const order = await orderRepository.findOrderForQuoteDocument(orderId);
  if (!order) return { status: "not_found" };
  if (!canViewOrder(user, order)) return { status: "forbidden" };

  const stored = await quoteRepository.findLatestQuote(order.id);
  const quote = stored ? toQuoteView(stored) : null;
  const brandQuote =
    order.staQuoteAmount && order.staQuoteResponse
      ? {
          response: order.staQuoteResponse,
          respondedOn: plainDate(order.staQuoteRespondedAt),
          ...(await brandQuoteAmounts(order, order.staQuoteAmount)),
        }
      : null;

  return {
    status: "ok",
    orderId: order.id,
    trackingPath:
      user.role === "TECNICO" ? null : trackingPath(order.trackingToken),
    document: {
      orderNumber: order.number,
      equipment: describeEquipment([
        order.equipmentType.name,
        order.brand,
        order.model,
        order.serialNumber ? `N.° de serie ${order.serialNumber}` : null,
      ]),
      branch: {
        name: order.branch.name,
        address: order.branch.address,
        whatsapp: order.branch.whatsapp,
        schedule: formatSchedule(
          parseStoredSchedule(order.branch.openingSchedule),
        ),
      },
      customer: {
        nameLabel: CUSTOMER_NAME_LABELS[order.customer.documentType],
        name: order.customer.name,
        documentType: order.customer.documentType,
        documentNumber: order.customer.documentNumber,
      },
      storeQuote: quote
        ? {
            issuedOn: formatPlainDate(toLimaPlainDate(quote.createdAt)),
            response: quote.response,
            respondedOn: plainDate(quote.respondedAt),
            items: quote.items.map((item) => ({
              id: item.id,
              type: item.type,
              description: item.description,
              options: item.options.map((option) => ({
                id: option.id,
                description: option.description,
                priceCents: option.priceCents,
                isRecommended: option.isRecommended,
                isSelected: option.isSelected,
              })),
            })),
            totalCents: quote.totalCents,
            approvedTotalCents: quote.approvedTotalCents,
          }
        : null,
      brandQuote,
    },
  };
}

// ── Cliente (consulta de seguimiento) ──────────────────────────

export type PublicQuoteDocumentResult =
  | { status: "not-found" }
  | { status: "locked" }
  | { status: "ok"; document: QuoteDocument };

/**
 * Cotización imprimible del cliente: exige la misma cookie firmada que la
 * consulta y muestra exactamente las cotizaciones que la consulta muestra.
 * Sin datos del titular (ni nombre ni documento), igual que la consulta.
 */
export async function getPublicQuoteDocument(
  token: string,
  accessCookie: string | undefined,
): Promise<PublicQuoteDocumentResult> {
  const view = await getTrackingView(token, accessCookie);
  if (view.status !== "ok") return view;
  return { status: "ok", document: toPublicDocument(view.order) };
}

export function toPublicDocument(order: PublicOrder): QuoteDocument {
  return {
    orderNumber: order.number,
    equipment: order.equipment,
    branch: order.branch,
    customer: null,
    storeQuote: order.quote ? toStoreDocument(order.quote) : null,
    brandQuote: order.brandQuote ? toBrandDocument(order.brandQuote) : null,
  };
}

function toStoreDocument(quote: PublicQuote): StoreQuoteDocument {
  return {
    issuedOn: quote.issuedOn,
    response: quote.response,
    respondedOn: quote.respondedOn,
    items: quote.items,
    totalCents: quote.totalCents,
    approvedTotalCents: quote.approvedTotalCents,
  };
}

function toBrandDocument(quote: PublicBrandQuote): BrandQuoteDocument {
  return {
    response: quote.response,
    respondedOn: quote.respondedOn,
    repairCents: quote.repairCents,
    managementCents: quote.managementCents,
    approveTotalCents: quote.approveTotalCents,
    rejectTotalCents: quote.rejectTotalCents,
  };
}
