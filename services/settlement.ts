// Liquidación: lo que se cobra según cómo terminó la orden
// (tabla del punto 24 de docs/prompt-1.md y HU-32).
// Se calcula SIEMPRE en el servidor; nunca se acepta un monto del navegador.
// Todos los montos están en céntimos enteros (ver lib/money.ts).

import type {
  OrderStatus,
  QuoteResponse,
  SettlementItemType,
  StaResolution,
} from "@/generated/prisma/enums";
import { assertCents } from "@/lib/money";

export type MoneyLine = { description: string; amountCents: number };

export type SettlementCase =
  /** Servicio aprobado y ejecutado, o servicio directo terminado. */
  | { kind: "REPAIR_EXECUTED"; executed: MoneyLine[] }
  /** Cotización rechazada por el cliente. */
  | { kind: "QUOTE_REJECTED"; discardWork: MoneyLine | null }
  /** Equipo sin solución. */
  | { kind: "NO_SOLUTION"; discardWork: MoneyLine | null }
  /** Reingreso dentro del plazo de garantía de servicio. */
  | { kind: "SERVICE_WARRANTY_REENTRY"; newParts: MoneyLine[] }
  /** Garantía aprobada por la marca (reparado o cambiado). */
  | { kind: "WARRANTY_APPROVED" }
  /** La marca dictamina falla de usuario. */
  | { kind: "USER_FAULT" }
  /** Cotización externa de la marca aprobada por el cliente. */
  | { kind: "STA_QUOTE_APPROVED"; staQuoteCents: number }
  /** Cotización externa de la marca rechazada por el cliente. */
  | { kind: "STA_QUOTE_REJECTED" };

export type Tariffs = {
  minDiagnosisFeeCents: number;
  managementFeeCents: number;
};

/** Ajustes de tarifa de una orden. Null = se usa la tarifa global. */
export type TariffOverrides = {
  diagnosisFeeCents: number | null;
  managementFeeCents: number | null;
};

/**
 * Tarifas que se aplican a una orden: la global, salvo que el ADMIN_SUCURSAL
 * o el ADMIN_GENERAL la haya ajustado para esa orden (con motivo en el historial).
 * Un ajuste de S/ 0 exonera esa tarifa.
 */
export function resolveOrderTariffs(
  global: Tariffs,
  overrides: TariffOverrides,
): Tariffs {
  if (overrides.diagnosisFeeCents !== null) {
    assertCents(overrides.diagnosisFeeCents);
  }
  if (overrides.managementFeeCents !== null) {
    assertCents(overrides.managementFeeCents);
  }
  return {
    minDiagnosisFeeCents:
      overrides.diagnosisFeeCents ?? global.minDiagnosisFeeCents,
    managementFeeCents:
      overrides.managementFeeCents ?? global.managementFeeCents,
  };
}

export type SettlementLine = { concept: string; amountCents: number };

export type Settlement = {
  lines: SettlementLine[];
  totalCents: number;
};

const DIAGNOSIS = "Diagnóstico";
const LABOR = "Mano de obra";
const MANAGEMENT = "Gestión de garantía";
const BRAND_REPAIR = "Reparación de la marca";
const BRAND_WARRANTY = "Garantía aprobada por la marca";

export function calculateSettlement(
  settlementCase: SettlementCase,
  tariffs: Tariffs,
): Settlement {
  assertCents(tariffs.minDiagnosisFeeCents);
  assertCents(tariffs.managementFeeCents);

  return withTotal(buildLines(settlementCase, tariffs));
}

function buildLines(
  settlementCase: SettlementCase,
  tariffs: Tariffs,
): SettlementLine[] {
  switch (settlementCase.kind) {
    case "REPAIR_EXECUTED":
      if (settlementCase.executed.length === 0) {
        throw new RangeError(
          "Un trabajo terminado necesita al menos un servicio o repuesto ejecutado.",
        );
      }
      return [
        { concept: DIAGNOSIS, amountCents: 0 },
        ...settlementCase.executed.map(toLine),
      ];

    case "QUOTE_REJECTED":
    case "NO_SOLUTION":
      // Con trabajo de descarte se cobra solo ese trabajo y se exonera el diagnóstico.
      // Su precio lo pone el técnico y nunca es S/ 0.
      if (settlementCase.discardWork) {
        if (settlementCase.discardWork.amountCents <= 0) {
          throw new RangeError(
            "El trabajo de descarte debe tener un precio mayor a S/ 0.",
          );
        }
        return [
          { concept: DIAGNOSIS, amountCents: 0 },
          toLine(settlementCase.discardWork),
        ];
      }
      return [
        { concept: DIAGNOSIS, amountCents: tariffs.minDiagnosisFeeCents },
      ];

    case "SERVICE_WARRANTY_REENTRY":
      return [
        { concept: DIAGNOSIS, amountCents: 0 },
        { concept: LABOR, amountCents: 0 },
        ...settlementCase.newParts.map(toLine),
      ];

    case "WARRANTY_APPROVED":
      return [{ concept: BRAND_WARRANTY, amountCents: 0 }];

    case "USER_FAULT":
    case "STA_QUOTE_REJECTED":
      return [{ concept: MANAGEMENT, amountCents: tariffs.managementFeeCents }];

    case "STA_QUOTE_APPROVED":
      assertCents(settlementCase.staQuoteCents);
      return [
        { concept: BRAND_REPAIR, amountCents: settlementCase.staQuoteCents },
        { concept: MANAGEMENT, amountCents: tariffs.managementFeeCents },
      ];
  }
}

function toLine(line: MoneyLine): SettlementLine {
  assertCents(line.amountCents);
  return { concept: line.description, amountCents: line.amountCents };
}

function withTotal(lines: SettlementLine[]): Settlement {
  return {
    lines,
    totalCents: lines.reduce((sum, line) => sum + line.amountCents, 0),
  };
}

// ── Caso de cobro de una orden (HU-32) ─────────────────────────

/** Estados en los que ya se sabe qué se cobra: listos o entregados. */
const SETTLED_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "LISTO_PARA_ENTREGA",
  "LISTO_ENTREGA_GARANTIA",
  "ENTREGADO",
]);

/** Lo que se necesita de la orden para saber cómo terminó. */
export type SettlementSource = {
  status: OrderStatus;
  /** Reingreso por garantía de servicio vinculado a su orden original. */
  isReentry: boolean;
  /** De qué estado llegó por última vez a LISTO_PARA_ENTREGA; null si no. */
  readyFrom: OrderStatus | null;
  staResolution: StaResolution | null;
  /** Cotización externa de la marca con la respuesta del cliente. */
  staQuote: { amountCents: number; response: QuoteResponse } | null;
  /** Lo que registró el técnico (HU-31). */
  items: {
    type: SettlementItemType;
    description: string;
    amountCents: number;
  }[];
};

export const SETTLEMENT_CASE_LABELS: Record<SettlementCase["kind"], string> = {
  REPAIR_EXECUTED: "Reparación ejecutada",
  QUOTE_REJECTED: "Cotización rechazada",
  NO_SOLUTION: "Equipo sin solución",
  SERVICE_WARRANTY_REENTRY: "Reingreso por garantía de servicio",
  WARRANTY_APPROVED: "Garantía aprobada por la marca",
  USER_FAULT: "Falla de usuario según la marca",
  STA_QUOTE_APPROVED: "Cotización de la marca aprobada",
  STA_QUOTE_REJECTED: "Cotización de la marca rechazada",
};

const ITEM_LABELS: Record<SettlementItemType, string> = {
  SERVICE: "Servicio",
  PART: "Repuesto",
  DISCARD: "Trabajo de descarte",
};

function itemLine(item: SettlementSource["items"][number]): MoneyLine {
  return {
    description: `${ITEM_LABELS[item.type]}: ${item.description}`,
    amountCents: item.amountCents,
  };
}

/**
 * Caso de la tabla del punto 24 según cómo terminó la orden (HU-32):
 * - Garantía (LISTO_ENTREGA_GARANTIA): la respuesta de la marca y, si cotizó,
 *   la respuesta del cliente.
 * - Servicio técnico: cómo llegó a LISTO_PARA_ENTREGA. "Trabajo terminado"
 *   cobra lo ejecutado; "Sin solución" y la cotización rechazada, el
 *   diagnóstico o el descarte. En un reingreso solo se cobran los repuestos.
 * null si la orden todavía no está lista o si falta lo que registra el
 * técnico (por ejemplo, una orden terminada antes de la HU-31).
 */
export function settlementCaseFor(
  source: SettlementSource,
): SettlementCase | null {
  if (!SETTLED_STATUSES.has(source.status)) return null;

  if (source.staResolution) {
    switch (source.staResolution) {
      case "WARRANTY_APPROVED":
        return { kind: "WARRANTY_APPROVED" };
      case "USER_FAULT":
        return { kind: "USER_FAULT" };
      case "EXTERNAL_QUOTE":
        if (source.staQuote?.response === "APPROVED") {
          return {
            kind: "STA_QUOTE_APPROVED",
            staQuoteCents: source.staQuote.amountCents,
          };
        }
        return source.staQuote?.response === "REJECTED"
          ? { kind: "STA_QUOTE_REJECTED" }
          : null;
      case "CREDIT_NOTE":
        return null;
    }
  }

  const discard = source.items.find((item) => item.type === "DISCARD");
  const discardWork = discard ? itemLine(discard) : null;
  switch (source.readyFrom) {
    case "EN_REPARACION": {
      if (source.isReentry) {
        // Punto 22: diagnóstico y mano de obra S/ 0; solo repuestos nuevos.
        return {
          kind: "SERVICE_WARRANTY_REENTRY",
          newParts: source.items
            .filter((item) => item.type === "PART")
            .map(itemLine),
        };
      }
      const executed = source.items
        .filter((item) => item.type !== "DISCARD")
        .map(itemLine);
      return executed.length > 0 ? { kind: "REPAIR_EXECUTED", executed } : null;
    }
    case "REINGRESO_GARANTIA_SERV":
      // "Solucionado": sin costo.
      return { kind: "SERVICE_WARRANTY_REENTRY", newParts: [] };
    case "EN_DIAGNOSTICO":
      return { kind: "NO_SOLUTION", discardWork };
    case "ESPERANDO_APROBACION":
      // En un reingreso, rechazar los repuestos no cobra diagnóstico.
      return source.isReentry
        ? { kind: "SERVICE_WARRANTY_REENTRY", newParts: [] }
        : { kind: "QUOTE_REJECTED", discardWork };
    default:
      return null;
  }
}
