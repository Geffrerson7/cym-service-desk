// Textos de la interfaz para los enums de la orden (tipo de atención,
// accesorios y estado físico). Los estados están en lib/order-status.ts.

import type {
  Accessory,
  CreditNoteType,
  OrderEventType,
  PaymentMethod,
  OrderType,
  PhysicalCondition,
  QuoteResponse,
  StaResolution,
  WarrantyCause,
} from "@/generated/prisma/enums";

export const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  SERVICE: "Servicio técnico",
  WARRANTY: "Garantía",
};

/** En el orden de la ficha (HU-07, criterio 1). */
export const ACCESSORY_LABELS: Record<Accessory, string> = {
  CHARGER: "Cargador",
  BATTERY: "Batería",
  CABLE: "Cable",
  MOUSE: "Mouse",
  CASE: "Maletín",
  COOLER: "Cooler",
  OTHER: "Otros",
};

/** En el orden de la ficha (HU-07, criterio 2). */
export const PHYSICAL_CONDITION_LABELS: Record<PhysicalCondition, string> = {
  GOOD: "Buen estado",
  SCRATCHES: "Rayaduras",
  DENTS: "Golpes",
  CRACKS: "Fisuras",
  MISSING_SCREWS: "Faltan tornillos",
};

/** Causa de la falla en garantía (HU-17), igual que las opciones del técnico. */
export const WARRANTY_CAUSE_LABELS: Record<WarrantyCause, string> = {
  MISUSE: "Mal uso",
  SOFTWARE: "Problema de software/configuración",
  FACTORY_DEFECT: "Defecto de fábrica",
};

/** Situación del envío a la marca en ENVIADO_A_STA (HU-18, decisión A). */
export const STA_SHIPMENT_LABELS = {
  PENDING: "Por enviar",
  SENT: "En la marca",
} as const;

export type StaShipmentState = keyof typeof STA_SHIPMENT_LABELS;

/** Opciones del filtro "Cotización" del listado. */
export const QUOTE_FILTER_LABELS = {
  "por-registrar": "Por registrar",
  "esperando-cliente": "Esperando al cliente",
  aprobadas: "Aprobadas",
  rechazadas: "Rechazadas",
} as const;

/** Respuesta de la marca (HU-19), igual que las opciones del cuadro. */
export const STA_RESOLUTION_LABELS: Record<StaResolution, string> = {
  WARRANTY_APPROVED: "Garantía aprobada (reparado o cambiado)",
  USER_FAULT: "Falla de usuario",
  EXTERNAL_QUOTE: "Cotización externa",
  CREDIT_NOTE: "Nota de crédito",
};

/** Método de pago al entregar (HU-33). */
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Efectivo",
  CARD: "Tarjeta",
  YAPE_PLIN: "Yape / Plin",
  TRANSFER: "Transferencia",
};

/** Cómo se aplica la nota de crédito de la marca (HU-29). */
export const CREDIT_NOTE_TYPE_LABELS: Record<CreditNoteType, string> = {
  PRODUCT_EXCHANGE: "Canje por producto equivalente",
  CREDIT_BALANCE: "Saldo a favor",
};

/** "Cargador, Mouse, Otros: funda" o "Sin accesorios" (HU-07, criterio 3). */
export function describeAccessories(
  accessories: readonly Accessory[],
  other: string | null,
): string {
  if (accessories.length === 0) return "Sin accesorios";
  return accessories
    .map((accessory) =>
      accessory === "OTHER" && other
        ? `${ACCESSORY_LABELS.OTHER}: ${other}`
        : ACCESSORY_LABELS[accessory],
    )
    .join(", ");
}

export function describeConditions(
  conditions: readonly PhysicalCondition[],
): string {
  if (conditions.length === 0) return "Sin registrar";
  return conditions
    .map((condition) => PHYSICAL_CONDITION_LABELS[condition])
    .join(", ");
}

/** Respuesta del cliente a la cotización (HU-26 y HU-27). */
export const QUOTE_RESPONSE_LABELS: Record<QuoteResponse, string> = {
  PENDING: "Esperando respuesta del cliente",
  APPROVED: "Aprobada por el cliente",
  REJECTED: "Rechazada por el cliente",
};

/** Título de cada entrada del historial de la orden. */
export const ORDER_EVENT_LABELS: Record<OrderEventType, string> = {
  CREATED: "Orden registrada",
  STATUS_CHANGED: "Cambio de estado",
  NOTE_ADDED: "Nota del trabajo",
  TECHNICIAN_ASSIGNED: "Técnico asignado",
  TRANSFERRED: "Transferencia",
  WARRANTY_EVALUATED: "Evaluación de garantía",
  STA_SENT: "Envío a la marca",
  STA_RESOLVED: "Respuesta de la marca",
  QUOTE_CREATED: "Cotización registrada",
  QUOTE_UPDATED: "Cotización corregida",
  QUOTE_APPROVED: "Cotización aprobada",
  QUOTE_REJECTED: "Cotización rechazada",
  SETTLEMENT_RECORDED: "Liquidación registrada",
  TARIFF_ADJUSTED: "Ajuste de tarifa",
  PAYMENT_RECORDED: "Cobro registrado",
  DELIVERED: "Entrega",
  DETAILS_UPDATED: "Datos corregidos",
  STATUS_REVERTED: "Estado revertido",
};

/** Carga de un técnico: "Sin órdenes activas", "1 orden activa", "3 órdenes activas". */
export function formatActiveOrders(count: number): string {
  if (count === 0) return "Sin órdenes activas";
  return count === 1 ? "1 orden activa" : `${count} órdenes activas`;
}

/** Cantidad de órdenes de un cliente (HU-21). */
export function formatOrderCount(count: number): string {
  if (count === 0) return "Sin órdenes";
  return count === 1 ? "1 orden" : `${count} órdenes`;
}
