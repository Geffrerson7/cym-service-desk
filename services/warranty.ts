// Reglas de garantía de producto (HU-16) y de garantía de servicio (HU-30).
// Todas las fechas son días calendario en America/Lima (ver lib/dates.ts).

import type { OrderStatus } from "@/generated/prisma/enums";
import {
  addDays,
  addMonths,
  daysBetween,
  formatPlainDate,
  isPlainDate,
  type PlainDate,
} from "@/lib/dates";

export type ProductWarrantyInput = {
  purchaseDate: PlainDate;
  warrantyMonths: number;
  /** Día de ingreso de la orden en Lima. */
  intakeDate: PlainDate;
  /** Excepción aprobada por la marca, marcada por el administrador. */
  brandException: boolean;
};

export type ProductWarrantyResult = {
  isValid: boolean;
  /** Último día de garantía. Siempre se calcula desde la fecha de compra. */
  expiresOn: PlainDate;
  nextStatus: Extract<OrderStatus, "EVALUACION_GARANTIA" | "EN_DIAGNOSTICO">;
};

/**
 * Vigente si la fecha de ingreso no supera la fecha de compra más el plazo.
 * Vencida → EN_DIAGNOSTICO, salvo excepción aprobada por la marca.
 * Los trámites anteriores no extienden el plazo.
 */
export function evaluateProductWarranty(
  input: ProductWarrantyInput,
): ProductWarrantyResult {
  assertPlainDate(input.purchaseDate, "fecha de compra");
  assertPlainDate(input.intakeDate, "fecha de ingreso");
  if (!Number.isInteger(input.warrantyMonths) || input.warrantyMonths < 1) {
    throw new RangeError("El plazo de garantía debe ser de al menos 1 mes.");
  }

  const expiresOn = addMonths(input.purchaseDate, input.warrantyMonths);
  const isValid = daysBetween(input.intakeDate, expiresOn) >= 0;
  return {
    isValid,
    expiresOn,
    nextStatus:
      isValid || input.brandException
        ? "EVALUACION_GARANTIA"
        : "EN_DIAGNOSTICO",
  };
}

export type ServiceWarrantyInput = {
  /** Día de entrega de la orden original en Lima. */
  deliveredOn: PlainDate;
  /** Día del reingreso en Lima. */
  reentryOn: PlainDate;
  /** Días de garantía de servicio de la configuración global (60 por defecto). */
  warrantyDays: number;
};

export type ServiceWarrantyResult = {
  isWithin: boolean;
  daysSinceDelivery: number;
  /** Último día en que el reingreso todavía está cubierto. */
  expiresOn: PlainDate;
  nextStatus: Extract<OrderStatus, "REINGRESO_GARANTIA_SERV" | "INGRESADO">;
};

/**
 * Un reingreso por la misma falla está cubierto si han pasado como máximo
 * `warrantyDays` días desde la entrega. Pasado el plazo, es una orden normal.
 */
export function evaluateServiceWarranty(
  input: ServiceWarrantyInput,
): ServiceWarrantyResult {
  assertPlainDate(input.deliveredOn, "fecha de entrega");
  assertPlainDate(input.reentryOn, "fecha de reingreso");
  if (!Number.isInteger(input.warrantyDays) || input.warrantyDays < 1) {
    throw new RangeError(
      "Los días de garantía de servicio deben ser al menos 1.",
    );
  }

  const daysSinceDelivery = daysBetween(input.deliveredOn, input.reentryOn);
  if (daysSinceDelivery < 0) {
    throw new RangeError("El reingreso no puede ser anterior a la entrega.");
  }

  const isWithin = daysSinceDelivery <= input.warrantyDays;
  return {
    isWithin,
    daysSinceDelivery,
    expiresOn: addDays(input.deliveredOn, input.warrantyDays),
    nextStatus: isWithin ? "REINGRESO_GARANTIA_SERV" : "INGRESADO",
  };
}

function assertPlainDate(value: PlainDate, label: string): void {
  if (!isPlainDate(value)) {
    throw new RangeError(`La ${label} no es una fecha válida: "${value}".`);
  }
}

export type WarrantyIntakeDecision = {
  isValid: boolean;
  expiresOn: PlainDate;
  /** Acción del cuadro (INGRESADO_GARANTIA → …) que aplica el administrador. */
  action: "WARRANTY_VALID" | "WARRANTY_EXPIRED";
  /** Texto para el historial y el detalle. */
  detail: string;
};

/**
 * Decide el paso desde INGRESADO_GARANTIA con los datos de compra (HU-16):
 * vigente o con excepción de la marca → "Garantía vigente" (EVALUACION_GARANTIA);
 * vencida → "Garantía vencida" (EN_DIAGNOSTICO, servicio técnico).
 */
export function decideWarrantyIntake(
  input: ProductWarrantyInput,
): WarrantyIntakeDecision {
  const result = evaluateProductWarranty(input);
  const until = formatPlainDate(result.expiresOn);
  if (result.isValid) {
    return {
      isValid: true,
      expiresOn: result.expiresOn,
      action: "WARRANTY_VALID",
      detail: `Garantía vigente hasta el ${until}.`,
    };
  }
  return input.brandException
    ? {
        isValid: false,
        expiresOn: result.expiresOn,
        action: "WARRANTY_VALID",
        detail: `Garantía vencida el ${until}, con excepción aprobada por la marca.`,
      }
    : {
        isValid: false,
        expiresOn: result.expiresOn,
        action: "WARRANTY_EXPIRED",
        detail: `Garantía vencida el ${until}: pasa a servicio técnico.`,
      };
}
