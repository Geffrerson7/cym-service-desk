// Consulta de seguimiento del cliente (HU-20). El cliente no tiene cuenta:
// abre el enlace o el QR y escribe el DNI o RUC del titular de la orden.
// Al coincidir, recibe una cookie firmada que vale solo para ese enlace.
// Con esa cookie ve la cotización y la aprueba o la rechaza (HU-27).

import type { QuoteItemType, QuoteResponse } from "@/generated/prisma/enums";
import {
  type ActionResult,
  fail,
  ok,
  TOO_MANY_ATTEMPTS,
} from "@/lib/action-result";
import { toLimaPlainDate, formatPlainDate } from "@/lib/dates";
import { isDemoMode } from "@/lib/demo";
import { decimalToCents, formatPEN } from "@/lib/money";
import { quoteTotalWithChoices } from "@/lib/quote";
import { type PublicStatus, publicStatusOf } from "@/lib/order-status";
import { getClientIp } from "@/lib/request";
import { formatSchedule, parseStoredSchedule } from "@/lib/schedule";
import type {
  QuoteResponseInput,
  StaQuoteResponseInput,
} from "@/lib/schemas/quote";
import type { TrackingAccessInput } from "@/lib/schemas/tracking";
import {
  createTrackingAccess,
  isTrackingTokenFormat,
  verifyTrackingAccess,
} from "@/lib/tracking-access";
import * as orderRepository from "@/repositories/order-repository";
import * as quoteRepository from "@/repositories/quote-repository";
import {
  hitRateLimit,
  resetRateLimit,
} from "@/repositories/rate-limit-repository";
import { resolveTransition } from "@/services/order-state-machine";
import { type QuoteView, toQuoteView } from "@/services/quotes";
import { getGlobalTariffs } from "@/services/settings";
import { getAmountDueForTracking } from "@/services/work-settlement";
import {
  calculateSettlement,
  resolveOrderTariffs,
} from "@/services/settlement";

export const ORDER_NOT_FOUND = "No encontramos esta orden";
export const DOCUMENT_MISMATCH =
  "El DNI o RUC no coincide con el del titular de esta orden.";
/** Texto exacto mientras el equipo espera su envío a la marca (decisión HU-17/18). */
export const STA_PENDING_NOTE =
  "Preparando envío al Servicio Técnico Autorizado";
export const STA_SENT_NOTE =
  "Tu equipo está en el Servicio Técnico Autorizado de la marca.";

const TRACKING_WINDOW_SECONDS = 15 * 60;
/** Intentos por enlace: un DNI tiene pocas cifras, así que se limita fuerte. */
const MAX_ATTEMPTS_PER_TOKEN = 5;
/** Intentos por IP (varias personas pueden compartir IP). */
const MAX_ATTEMPTS_PER_IP = 30;

export type PublicQuoteOption = {
  id: string;
  description: string | null;
  priceCents: number;
  isRecommended: boolean;
  isSelected: boolean;
};

/** Cotización que ve el cliente: sin autor ni datos internos. */
export type PublicQuote = {
  /** Fecha en que la tienda registró la cotización (dd/mm/aaaa, Lima). */
  issuedOn: string;
  response: QuoteResponse;
  respondedOn: string | null;
  items: {
    id: string;
    type: QuoteItemType;
    description: string;
    options: PublicQuoteOption[];
  }[];
  /** Con la opción recomendada de cada repuesto. */
  totalCents: number;
  /** Con las opciones elegidas; null si no la aprobó. */
  approvedTotalCents: number | null;
  /** Puede aprobar o rechazar ahora (pendiente y fuera del modo demo). */
  canRespond: boolean;
  /** Motivo por el que no puede responder estando pendiente (modo demo). */
  readOnlyNote: string | null;
};

/**
 * Cotización externa de la marca que ve el cliente (HU-28): la reparación de
 * la marca, la gestión y lo que pagaría según su respuesta.
 */
export type PublicBrandQuote = {
  response: QuoteResponse;
  respondedOn: string | null;
  repairCents: number;
  managementCents: number;
  /** Si aprueba: reparación de la marca + gestión. */
  approveTotalCents: number;
  /** Si rechaza: solo la gestión. */
  rejectTotalCents: number;
  /** Puede aprobar o rechazar ahora (pendiente y fuera del modo demo). */
  canRespond: boolean;
  /** Motivo por el que no puede responder estando pendiente (modo demo). */
  readOnlyNote: string | null;
};

export type PublicOrder = {
  number: string;
  equipment: string;
  receivedOn: string;
  status: PublicStatus;
  /** Detalle adicional del estado (envío a la marca); null si no aplica. */
  statusNote: string | null;
  branch: {
    name: string;
    address: string;
    whatsapp: string;
    schedule: string;
  };
  /** Cotización vigente (HU-27); null si no hay nada que mostrar. */
  quote: PublicQuote | null;
  /** Espera aprobación, pero la tienda aún no registra la cotización. */
  quotePreparing: boolean;
  /** Cotización externa de la marca (HU-28); null si no hay. */
  brandQuote: PublicBrandQuote | null;
  /**
   * Total a pagar al recoger (HU-32, criterio 5): solo en "Listo para recojo"
   * y si la cotización de la marca no lo muestra ya. null si no aplica.
   */
  amountDueCents: number | null;
};

export type TrackingView =
  | { status: "not-found" }
  | { status: "locked" }
  | { status: "ok"; order: PublicOrder };

function trackingSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Falta BETTER_AUTH_SECRET.");
  return secret;
}

/**
 * Lo que ve quien abre el enlace: "no encontrada" si el token no existe,
 * "bloqueada" si aún no escribió el documento (o su acceso venció) y la
 * consulta completa si la cookie es válida para ese token.
 */
export async function getTrackingView(
  token: string,
  accessCookie: string | undefined,
): Promise<TrackingView> {
  if (!isTrackingTokenFormat(token)) return { status: "not-found" };
  const order = await orderRepository.findOrderByTrackingToken(token);
  if (!order) return { status: "not-found" };
  if (!verifyTrackingAccess(accessCookie, token, trackingSecret())) {
    return { status: "locked" };
  }

  const stored = await quoteRepository.findLatestQuote(order.id);
  const waiting = order.status === "ESPERANDO_APROBACION";
  // Una cotización pendiente solo se muestra mientras la orden la espera; una
  // ya respondida se sigue mostrando con su respuesta (criterio 4).
  const visibleQuote =
    stored && (stored.response !== "PENDING" || waiting)
      ? toQuoteView(stored)
      : null;

  const status = publicStatusOf(order.status);
  const brandQuote = await toPublicBrandQuote(order);
  const amountDueCents =
    status === "READY" && !brandQuote
      ? await getAmountDueForTracking(order.id)
      : null;

  const equipment = [order.equipmentType.name, order.brand, order.model]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" · ");

  return {
    status: "ok",
    order: {
      number: order.number,
      equipment,
      receivedOn: formatPlainDate(toLimaPlainDate(order.receivedAt)),
      status,
      statusNote:
        order.status === "ENVIADO_A_STA"
          ? order.staSentAt
            ? STA_SENT_NOTE
            : STA_PENDING_NOTE
          : null,
      branch: {
        name: order.branch.name,
        address: order.branch.address,
        whatsapp: order.branch.whatsapp,
        schedule: formatSchedule(
          parseStoredSchedule(order.branch.openingSchedule),
        ),
      },
      quote: visibleQuote ? toPublicQuote(visibleQuote, waiting) : null,
      quotePreparing: waiting && !(stored && stored.response === "PENDING"),
      brandQuote,
      amountDueCents,
    },
  };
}

type TrackedOrder = NonNullable<
  Awaited<ReturnType<typeof orderRepository.findOrderByTrackingToken>>
>;

/**
 * Montos de la cotización de la marca con las tarifas de la orden (la global
 * o su ajuste): aprobada, reparación + gestión; rechazada, solo la gestión
 * (punto 24 de docs/prompt-1.md). Siempre en el servidor.
 */
export async function brandQuoteAmounts(
  order: Pick<TrackedOrder, "diagnosisFeeOverride" | "managementFeeOverride">,
  staQuoteAmount: NonNullable<TrackedOrder["staQuoteAmount"]>,
) {
  const tariffs = resolveOrderTariffs(await getGlobalTariffs(), {
    diagnosisFeeCents: order.diagnosisFeeOverride
      ? decimalToCents(order.diagnosisFeeOverride)
      : null,
    managementFeeCents: order.managementFeeOverride
      ? decimalToCents(order.managementFeeOverride)
      : null,
  });
  const repairCents = decimalToCents(staQuoteAmount);
  return {
    repairCents,
    managementCents: tariffs.managementFeeCents,
    approveTotalCents: calculateSettlement(
      { kind: "STA_QUOTE_APPROVED", staQuoteCents: repairCents },
      tariffs,
    ).totalCents,
    rejectTotalCents: calculateSettlement(
      { kind: "STA_QUOTE_REJECTED" },
      tariffs,
    ).totalCents,
  };
}

/**
 * La cotización de la marca se muestra mientras la orden la espera y, ya
 * respondida, con su respuesta y el monto a pagar.
 */
async function toPublicBrandQuote(
  order: TrackedOrder,
): Promise<PublicBrandQuote | null> {
  const response = order.staQuoteResponse;
  if (!order.staQuoteAmount || !response) return null;
  const waiting = order.status === "ESPERANDO_APROB_STA";
  const pending = response === "PENDING";
  if (pending && !waiting) return null;

  const demo = isDemoMode();
  return {
    response,
    respondedOn: order.staQuoteRespondedAt
      ? formatPlainDate(toLimaPlainDate(order.staQuoteRespondedAt))
      : null,
    ...(await brandQuoteAmounts(order, order.staQuoteAmount)),
    canRespond: pending && !demo,
    readOnlyNote: pending && demo ? DEMO_TRACKING_READ_ONLY : null,
  };
}

export const DEMO_TRACKING_READ_ONLY =
  "Esta es una consulta de demostración: no se pueden aprobar ni rechazar cotizaciones.";

function toPublicQuote(quote: QuoteView, waiting: boolean): PublicQuote {
  const pending = quote.response === "PENDING";
  const demo = isDemoMode();
  return {
    issuedOn: formatPlainDate(toLimaPlainDate(quote.createdAt)),
    response: quote.response,
    respondedOn: quote.respondedAt
      ? formatPlainDate(toLimaPlainDate(quote.respondedAt))
      : null,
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
    canRespond: pending && waiting && !demo,
    readOnlyNote: pending && waiting && demo ? DEMO_TRACKING_READ_ONLY : null,
  };
}

// ── Respuesta del cliente a la cotización (HU-27) ──────────────

export const ACCESS_EXPIRED =
  "Tu acceso a la consulta venció. Vuelve a escribir el DNI o RUC del titular.";
export const QUOTE_ALREADY_ANSWERED =
  "Esta cotización ya fue respondida y no se puede cambiar.";
export const NO_QUOTE_TO_ANSWER =
  "Esta orden no tiene una cotización pendiente de respuesta.";
export const CHOOSE_EACH_PART = "Elige una opción en cada repuesto.";

/** Intentos de respuesta: generosos para el cliente, pero con tope. */
const MAX_RESPONSES_PER_TOKEN = 10;
const MAX_RESPONSES_PER_IP = 30;

/**
 * Opción que se ejecutará en cada línea: la única, o la que eligió el cliente
 * en los repuestos con varias. null si falta elegir alguna o se envió una
 * opción que no es de la cotización.
 */
export function resolveSelections(
  items: readonly { options: readonly { id: string }[] }[],
  selections: readonly string[],
): string[] | null {
  const chosen = new Set(selections);
  const known = new Set(
    items.flatMap((item) => item.options.map((option) => option.id)),
  );
  if ([...chosen].some((id) => !known.has(id))) return null;

  const result: string[] = [];
  for (const item of items) {
    const [only] = item.options;
    if (item.options.length === 1 && only) {
      result.push(only.id);
      continue;
    }
    const picked = item.options.filter((option) => chosen.has(option.id));
    if (picked.length !== 1 || !picked[0]) return null;
    result.push(picked[0].id);
  }
  return result;
}

function describeChoices(quote: QuoteView, selectedIds: string[]): string {
  const selected = new Set(selectedIds);
  const lines = quote.items
    .filter((item) => item.options.length > 1)
    .map((item) => {
      const option = item.options.find((o) => selected.has(o.id));
      const name = option?.description ? ` ${option.description}` : "";
      return `${item.description} —${name} ${formatPEN(option?.priceCents ?? 0)}`;
    });
  const total = formatPEN(quoteTotalWithChoices(quote.items, selected));
  return lines.length > 0
    ? `Opciones elegidas: ${lines.join("; ")}. / Total aprobado: ${total}`
    : `Total aprobado: ${total}`;
}

/**
 * Comprobaciones de toda respuesta del cliente a una cotización (HU-27 y
 * HU-28): fuera del modo demo, con un enlace válido, dentro del límite de
 * intentos (compartido por ambas cotizaciones) y con la cookie de acceso de
 * ese enlace. Devuelve el error o null si puede seguir.
 */
async function checkClientResponse(
  token: string,
  accessCookie: string | undefined,
  requestHeaders: Headers,
): Promise<string | null> {
  if (isDemoMode()) return DEMO_TRACKING_READ_ONLY;
  if (!isTrackingTokenFormat(token)) return ORDER_NOT_FOUND;

  const [tokenAttempts, ipAttempts] = await Promise.all([
    hitRateLimit(`quote:token:${token}`, TRACKING_WINDOW_SECONDS),
    hitRateLimit(
      `quote:ip:${getClientIp(requestHeaders)}`,
      TRACKING_WINDOW_SECONDS,
    ),
  ]);
  if (
    tokenAttempts > MAX_RESPONSES_PER_TOKEN ||
    ipAttempts > MAX_RESPONSES_PER_IP
  ) {
    return TOO_MANY_ATTEMPTS;
  }

  if (!verifyTrackingAccess(accessCookie, token, trackingSecret())) {
    return ACCESS_EXPIRED;
  }
  return null;
}

/**
 * El cliente aprueba o rechaza la cotización desde la consulta (HU-27).
 * Exige la cookie de acceso de ese enlace, limita los intentos, valida la
 * transición con la máquina de estados y solo responde una vez.
 */
export async function respondToQuote(
  token: string,
  accessCookie: string | undefined,
  input: QuoteResponseInput,
  requestHeaders: Headers,
): Promise<ActionResult<{ response: "APPROVED" | "REJECTED" }>> {
  const denied = await checkClientResponse(token, accessCookie, requestHeaders);
  if (denied) return fail(denied);
  const order = await orderRepository.findOrderByTrackingToken(token);
  if (!order) return fail(ORDER_NOT_FOUND);

  const stored = await quoteRepository.findLatestQuote(order.id);
  if (stored && stored.response !== "PENDING") {
    return fail(QUOTE_ALREADY_ANSWERED);
  }
  if (!stored) return fail(NO_QUOTE_TO_ANSWER);
  if (order.status !== "ESPERANDO_APROBACION") return fail(NO_QUOTE_TO_ANSWER);

  const approve = input.decision === "APPROVE";
  const transition = resolveTransition(
    order.status,
    approve ? "APPROVE_QUOTE" : "REJECT_QUOTE",
    "CLIENTE",
  );
  // El destino lo decide la máquina de estados (único lugar del cuadro).
  if (
    !transition.ok ||
    (transition.to !== "EN_REPARACION" &&
      transition.to !== "LISTO_PARA_ENTREGA")
  ) {
    return fail(NO_QUOTE_TO_ANSWER);
  }

  const quote = toQuoteView(stored);
  const selectedOptionIds = approve
    ? resolveSelections(quote.items, input.selections)
    : [];
  if (!selectedOptionIds) return fail(CHOOSE_EACH_PART);

  const outcome = await quoteRepository.respondToQuote({
    orderId: order.id,
    quoteId: stored.id,
    fromStatus: "ESPERANDO_APROBACION",
    toStatus: transition.to,
    response: approve ? "APPROVED" : "REJECTED",
    selectedOptionIds,
    detail: approve
      ? describeChoices(quote, selectedOptionIds)
      : `Total cotizado: ${formatPEN(quote.totalCents)}`,
    statusDetail: approve
      ? "El cliente aprobó la cotización desde la consulta."
      : "El cliente rechazó la cotización desde la consulta.",
  });
  if (outcome === "answered") return fail(QUOTE_ALREADY_ANSWERED);
  if (outcome === "changed") return fail(NO_QUOTE_TO_ANSWER);
  return ok({ response: approve ? "APPROVED" : "REJECTED" });
}

// ── Respuesta del cliente a la cotización de la marca (HU-28) ──

/**
 * El cliente aprueba o rechaza la cotización externa de la marca desde la
 * consulta (HU-28). Mismas reglas que la HU-27: cookie de acceso, límite de
 * intentos, una sola vez y nada en el modo demo. En ambos casos la orden pasa
 * a LISTO_ENTREGA_GARANTIA (criterio 3); el monto a pagar lo calcula el
 * servidor con las tarifas de la orden (criterio 4).
 */
export async function respondToStaQuote(
  token: string,
  accessCookie: string | undefined,
  input: StaQuoteResponseInput,
  requestHeaders: Headers,
): Promise<ActionResult<{ response: "APPROVED" | "REJECTED" }>> {
  const denied = await checkClientResponse(token, accessCookie, requestHeaders);
  if (denied) return fail(denied);
  const order = await orderRepository.findOrderByTrackingToken(token);
  if (!order) return fail(ORDER_NOT_FOUND);

  if (
    order.staQuoteResponse === "APPROVED" ||
    order.staQuoteResponse === "REJECTED"
  ) {
    return fail(QUOTE_ALREADY_ANSWERED);
  }
  if (
    order.status !== "ESPERANDO_APROB_STA" ||
    order.staQuoteResponse !== "PENDING" ||
    !order.staQuoteAmount
  ) {
    return fail(NO_QUOTE_TO_ANSWER);
  }

  const approve = input.decision === "APPROVE";
  const transition = resolveTransition(
    order.status,
    approve ? "APPROVE_QUOTE" : "REJECT_QUOTE",
    "CLIENTE",
  );
  if (!transition.ok) return fail(NO_QUOTE_TO_ANSWER);

  const amounts = await brandQuoteAmounts(order, order.staQuoteAmount);
  const due = approve ? amounts.approveTotalCents : amounts.rejectTotalCents;
  const outcome = await orderRepository.respondToStaQuote({
    orderId: order.id,
    toStatus: transition.to,
    response: approve ? "APPROVED" : "REJECTED",
    detail: approve
      ? `Cotización de la marca aprobada: reparación ${formatPEN(amounts.repairCents)} + gestión ${formatPEN(amounts.managementCents)} = ${formatPEN(due)}.`
      : `Cotización de la marca rechazada (reparación ${formatPEN(amounts.repairCents)}). Paga solo la gestión: ${formatPEN(due)}.`,
    statusDetail: approve
      ? "El cliente aprobó la cotización de la marca desde la consulta."
      : "El cliente rechazó la cotización de la marca desde la consulta.",
  });
  if (outcome === "answered") return fail(QUOTE_ALREADY_ANSWERED);
  if (outcome === "changed") return fail(NO_QUOTE_TO_ANSWER);
  return ok({ response: approve ? "APPROVED" : "REJECTED" });
}

/**
 * Compara el documento escrito con el del titular. Si coincide, devuelve el
 * valor de la cookie de acceso. Limita los intentos por enlace y por IP.
 */
export async function verifyTrackingDocument(
  token: string,
  input: TrackingAccessInput,
  requestHeaders: Headers,
): Promise<ActionResult<{ access: string }>> {
  if (!isTrackingTokenFormat(token)) return fail(ORDER_NOT_FOUND);

  const tokenKey = `tracking:token:${token}`;
  const ipKey = `tracking:ip:${getClientIp(requestHeaders)}`;
  const [tokenAttempts, ipAttempts] = await Promise.all([
    hitRateLimit(tokenKey, TRACKING_WINDOW_SECONDS),
    hitRateLimit(ipKey, TRACKING_WINDOW_SECONDS),
  ]);
  if (
    tokenAttempts > MAX_ATTEMPTS_PER_TOKEN ||
    ipAttempts > MAX_ATTEMPTS_PER_IP
  ) {
    return fail(TOO_MANY_ATTEMPTS);
  }

  const order = await orderRepository.findOrderByTrackingToken(token);
  if (!order) return fail(ORDER_NOT_FOUND);
  if (order.customer.documentNumber !== input.document) {
    return fail(DOCUMENT_MISMATCH, { document: DOCUMENT_MISMATCH });
  }

  await resetRateLimit(tokenKey);
  return ok({ access: createTrackingAccess(token, trackingSecret()) });
}
