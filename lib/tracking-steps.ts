// Pasos de la línea de progreso que ve el cliente en la consulta. Usa solo
// el estado sencillo del punto 26 de docs/prompt-1.md y la respuesta a la
// cotización: nunca estados internos ni fechas del historial.

import type { QuoteResponse } from "@/generated/prisma/enums";
import { PUBLIC_STATUS, type PublicStatus } from "@/lib/order-status";

export type StepKey =
  "RECEIVED" | "QUOTE" | "IN_PROCESS" | "READY" | "DELIVERED" | "CREDIT_NOTE";

export type StepState = "done" | "current" | "upcoming";

export type TrackingStep = {
  key: StepKey;
  label: string;
  /** Detalle del paso (solo en el ingreso y en el paso actual). */
  note: string | null;
  state: StepState;
  /** El trazo cierra en el check: listo para recojo, entregado o cerrado. */
  check: boolean;
};

// Los estados usan las etiquetas oficiales (lib/order-status.ts); aquí solo
// se nombran los hitos que no son un estado: el ingreso y la respuesta.
const QUOTE_LABELS: Record<QuoteResponse, string> = {
  PENDING: PUBLIC_STATUS.WAITING_APPROVAL.label,
  APPROVED: "Cotización aprobada",
  REJECTED: "Cotización rechazada",
};

/** Paso al que corresponde cada estado sencillo. */
const CURRENT_STEP: Record<PublicStatus, StepKey> = {
  IN_PROCESS: "IN_PROCESS",
  WAITING_APPROVAL: "QUOTE",
  READY: "READY",
  DELIVERED: "DELIVERED",
  CREDIT_NOTE: "CREDIT_NOTE",
};

const CHECK_STEPS: ReadonlySet<StepKey> = new Set([
  "READY",
  "DELIVERED",
  "CREDIT_NOTE",
]);

export function trackingSteps(input: {
  status: PublicStatus;
  receivedOn: string;
  /** Detalle del estado (por ejemplo, el envío a la marca). */
  statusNote: string | null;
  /** Respuesta a la cotización vigente que ve el cliente; null si no hay. */
  quoteResponse: QuoteResponse | null;
  /** Espera aprobación, pero la tienda aún no registra la cotización. */
  quotePreparing: boolean;
  /** La cotización es la externa de la marca (HU-28). */
  quoteFromBrand?: boolean;
}): TrackingStep[] {
  const waiting = input.status === "WAITING_APPROVAL";
  const answered =
    input.quoteResponse === "APPROVED" || input.quoteResponse === "REJECTED";
  const rejected = input.quoteResponse === "REJECTED";
  const hasQuoteStep = waiting || answered;

  const keys: StepKey[] = ["RECEIVED"];
  if (hasQuoteStep) keys.push("QUOTE");
  // Con la cotización rechazada no hay reparación, salvo que la orden siga
  // en proceso (por ejemplo, si la tienda deshizo el cambio).
  if (!rejected || input.status === "IN_PROCESS") keys.push("IN_PROCESS");
  if (input.status === "CREDIT_NOTE") keys.push("CREDIT_NOTE");
  else keys.push("READY", "DELIVERED");

  const currentIndex = keys.indexOf(CURRENT_STEP[input.status]);

  return keys.map((key, index) => {
    const state: StepState =
      index < currentIndex
        ? "done"
        : index === currentIndex
          ? "current"
          : "upcoming";
    return {
      key,
      label: labelFor(key, waiting ? "PENDING" : input.quoteResponse),
      note: noteFor(key, state, input),
      state,
      check: CHECK_STEPS.has(key) && state !== "upcoming",
    };
  });
}

function labelFor(key: StepKey, quoteResponse: QuoteResponse | null): string {
  switch (key) {
    case "RECEIVED":
      return "Recibido";
    case "QUOTE":
      return QUOTE_LABELS[quoteResponse ?? "PENDING"];
    case "IN_PROCESS":
    case "READY":
    case "DELIVERED":
    case "CREDIT_NOTE":
      return PUBLIC_STATUS[key].label;
  }
}

function noteFor(
  key: StepKey,
  state: StepState,
  input: Parameters<typeof trackingSteps>[0],
): string | null {
  if (key === "RECEIVED") return `Ingresó el ${input.receivedOn}.`;
  if (state !== "current") return null;
  switch (key) {
    case "QUOTE":
      if (input.quoteFromBrand) {
        return "La marca revisó tu equipo. Revisa su cotización y respóndenos.";
      }
      return input.quotePreparing
        ? "Revisamos tu equipo y estamos preparando la cotización."
        : "Revisamos tu equipo. Revisa la cotización y respóndenos.";
    case "IN_PROCESS":
      return (
        input.statusNote ??
        (input.quoteResponse === "APPROVED"
          ? "Estamos reparando tu equipo."
          : "Estamos revisando tu equipo.")
      );
    case "READY":
      return "Puedes recogerlo en la sucursal.";
    case "CREDIT_NOTE":
      return "La marca emitió una nota de crédito por tu equipo. Acércate a la sucursal para el canje o el saldo a favor.";
    default:
      return null;
  }
}
