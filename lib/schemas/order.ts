import { z } from "zod";

import {
  Accessory,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PhysicalCondition,
} from "@/generated/prisma/enums";
import { customerFields, refineCustomer } from "@/lib/schemas/customer";
import { amountSchema, requiredText } from "@/lib/schemas/common";
import { isPlainDate, todayInLima } from "@/lib/dates";

/** Texto opcional: vacío se guarda como null. */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, { error: `Máximo ${max} caracteres.` })
    .transform((value) => value || null);
}

const ACCESSORY_ORDER = Object.values(Accessory);
const CONDITION_ORDER = Object.values(PhysicalCondition);

/** Casillas marcadas: sin repetidos y en el orden de la ficha. */
/**
 * Datos de compra de una orden de garantía (HU-16, criterio 1): comprobante,
 * fecha de compra (no futura) y plazo en meses. La excepción de la marca es
 * opcional (criterio 4).
 */
export const warrantyPurchaseSchema = z.object({
  purchaseReceipt: requiredText(
    "Escribe el número de comprobante (boleta o factura).",
    30,
  ),
  purchaseDate: z
    .string({ error: "Escribe la fecha de compra." })
    .trim()
    .min(1, { error: "Escribe la fecha de compra." })
    .refine(isPlainDate, { error: "Escribe una fecha válida." })
    .refine((date) => date <= todayInLima(), {
      error: "La fecha de compra no puede ser posterior a hoy.",
    }),
  warrantyMonths: z
    .string({ error: "Escribe el plazo en meses." })
    .trim()
    .min(1, { error: "Escribe el plazo en meses." })
    .regex(/^\d+$/, { error: "Escribe un número entero de meses." })
    .transform(Number)
    .pipe(
      z
        .number()
        .min(1, { error: "El plazo debe ser de 1 a 120 meses." })
        .max(120, { error: "El plazo debe ser de 1 a 120 meses." }),
    ),
  warrantyException: z.boolean(),
});

export type WarrantyPurchaseInput = z.infer<typeof warrantyPurchaseSchema>;

const WARRANTY_KEYS = [
  "purchaseReceipt",
  "purchaseDate",
  "warrantyMonths",
  "warrantyException",
] as const;

const accessoriesSchema = z
  .array(z.enum(Accessory, { error: "Revisa los accesorios." }), {
    error: "Revisa los accesorios.",
  })
  .transform((items) => ACCESSORY_ORDER.filter((item) => items.includes(item)));
const conditionsSchema = z
  .array(z.enum(PhysicalCondition, { error: "Revisa el estado físico." }), {
    error: "Revisa el estado físico.",
  })
  .transform((items) => CONDITION_ORDER.filter((item) => items.includes(item)));

const orderFields = {
  /** HU-04, criterio 3. */
  type: z.enum(OrderType, { error: "Elige el tipo de atención." }),
  /** Solo lo usa el ADMIN_GENERAL; al ADMIN_SUCURSAL se le asigna su sucursal. */
  branchId: z.string().trim().optional(),
  ...customerFields,
  // Equipo y falla (HU-06)
  equipmentTypeId: z
    .string({ error: "Elige el tipo de equipo." })
    .trim()
    .min(1, { error: "Elige el tipo de equipo." }),
  brand: optionalText(60),
  model: optionalText(60),
  serialNumber: optionalText(60),
  reportedFault: requiredText("Describe la falla reportada.", 1000),
  // Accesorios y estado físico (HU-07)
  accessories: accessoriesSchema,
  accessoriesOther: optionalText(120),
  physicalConditions: conditionsSchema,
  physicalNotes: optionalText(500),
  // Datos de compra (HU-16): obligatorios solo en garantía (ver refineWarranty).
  purchaseReceipt: z.string(),
  purchaseDate: z.string(),
  warrantyMonths: z.string(),
  warrantyException: z.boolean(),
};

/** HU-16, criterio 1: en garantía, los datos de compra son obligatorios. */
function refineWarranty(
  order: {
    type: OrderType;
    purchaseReceipt: string;
    purchaseDate: string;
    warrantyMonths: string;
    warrantyException: boolean;
  },
  context: z.RefinementCtx,
) {
  if (order.type !== "WARRANTY") return;
  const result = warrantyPurchaseSchema.safeParse(order);
  if (result.success) return;
  for (const issue of result.error.issues) {
    context.addIssue({
      code: "custom",
      path: issue.path,
      message: issue.message,
    });
  }
}

function refineAccessories(
  order: { accessories: Accessory[]; accessoriesOther: string | null },
  context: z.RefinementCtx,
) {
  if (order.accessories.includes("OTHER") && !order.accessoriesOther) {
    context.addIssue({
      code: "custom",
      path: ["accessoriesOther"],
      message: "Indica qué otros accesorios deja.",
    });
  }
}

/**
 * Cada refinamiento corre aunque otros campos tengan errores: así el error del
 * documento o de "Otros" aparece al salir del campo, sin esperar al resto.
 */
function onlyIfValid(fields: readonly string[]) {
  return {
    when: (payload: { issues: readonly { path?: PropertyKey[] }[] }) =>
      payload.issues.every(
        (issue) => !fields.includes(String(issue.path?.[0] ?? "")),
      ),
  };
}
const CUSTOMER_KEYS = ["documentType", "documentNumber", "name"];
const ACCESSORY_KEYS = ["accessories", "accessoriesOther"];
const WARRANTY_REFINE_KEYS = ["type", ...WARRANTY_KEYS];

/** Crear una orden (HU-04 a HU-07). Las fotos se validan aparte, por sus bytes. */
export const orderCreateSchema = z
  .object(orderFields)
  .superRefine(refineCustomer, onlyIfValid(CUSTOMER_KEYS))
  .superRefine(refineAccessories, onlyIfValid(ACCESSORY_KEYS))
  .superRefine(refineWarranty, onlyIfValid(WARRANTY_REFINE_KEYS))
  .transform(
    ({
      purchaseReceipt,
      purchaseDate,
      warrantyMonths,
      warrantyException,
      ...order
    }) => ({
      ...order,
      // "Otros" solo se guarda si se marcó la casilla.
      accessoriesOther: order.accessories.includes("OTHER")
        ? order.accessoriesOther
        : null,
      // Ya validados por refineWarranty; en servicio técnico no se guardan.
      warranty:
        order.type === "WARRANTY"
          ? warrantyPurchaseSchema.parse({
              purchaseReceipt,
              purchaseDate,
              warrantyMonths,
              warrantyException,
            })
          : null,
    }),
  );

/** Variante del formulario del ADMIN_GENERAL: la sucursal es obligatoria. */
export const orderCreateWithBranchSchema = z
  .object({
    ...orderFields,
    branchId: z
      .string({ error: "Elige la sucursal." })
      .trim()
      .min(1, { error: "Elige la sucursal." }),
  })
  .superRefine(refineCustomer, onlyIfValid(CUSTOMER_KEYS))
  .superRefine(refineAccessories, onlyIfValid(ACCESSORY_KEYS))
  .superRefine(refineWarranty, onlyIfValid(WARRANTY_REFINE_KEYS));

export type OrderCreateInput = z.infer<typeof orderCreateSchema>;

// ── Reingreso por garantía de servicio (HU-30) ──────────────────

export const REENTRY_SEARCH_INVALID =
  "Escribe el número de orden (por ejemplo, TRU-000123) o el DNI o RUC del cliente.";

/**
 * Búsqueda de la orden original (HU-30, criterio 1): por número de orden
 * (sin importar mayúsculas ni los ceros a la izquierda) o por el DNI (8
 * dígitos) o RUC (11 dígitos) del cliente.
 */
export const reentrySearchSchema = z
  .string({ error: REENTRY_SEARCH_INVALID })
  .trim()
  .transform((value, context) => {
    const number = /^([A-Za-z]{3})-?(\d{1,6})$/.exec(value);
    if (number) {
      return {
        kind: "number" as const,
        number: `${number[1].toUpperCase()}-${number[2].padStart(6, "0")}`,
      };
    }
    if (/^(\d{8}|\d{11})$/.test(value)) {
      return { kind: "document" as const, documentNumber: value };
    }
    context.addIssue({ code: "custom", message: REENTRY_SEARCH_INVALID });
    return z.NEVER;
  });

export type ReentrySearch = z.output<typeof reentrySearchSchema>;

const reentryFields = {
  /** Solo lo usa el ADMIN_GENERAL; al ADMIN_SUCURSAL se le asigna su sucursal. */
  branchId: z.string().trim().optional(),
  reportedFault: orderFields.reportedFault,
  accessories: accessoriesSchema,
  accessoriesOther: optionalText(120),
  physicalConditions: conditionsSchema,
  physicalNotes: optionalText(500),
};

/**
 * Datos del reingreso (HU-30): el cliente y el equipo se copian de la orden
 * original en el servidor; aquí solo va lo que se registra de nuevo en el
 * mostrador: la falla, los accesorios y el estado físico.
 */
export const orderReentrySchema = z
  .object(reentryFields)
  .superRefine(refineAccessories, onlyIfValid(ACCESSORY_KEYS))
  .transform((order) => ({
    ...order,
    accessoriesOther: order.accessories.includes("OTHER")
      ? order.accessoriesOther
      : null,
  }));

/** Variante del formulario del ADMIN_GENERAL: la sucursal es obligatoria. */
export const orderReentryWithBranchSchema = z
  .object({
    ...reentryFields,
    branchId: z
      .string({ error: "Elige la sucursal." })
      .trim()
      .min(1, { error: "Elige la sucursal." }),
  })
  .superRefine(refineAccessories, onlyIfValid(ACCESSORY_KEYS));

export type OrderReentryInput = z.output<typeof orderReentrySchema>;

/** Valores del filtro "Envío a la marca" en la URL (?envio=…). */
export const STA_SHIPMENT_FILTERS = ["por-enviar", "en-la-marca"] as const;
export type StaShipmentFilter = (typeof STA_SHIPMENT_FILTERS)[number];

/**
 * Valores del filtro "Cotización" en la URL (?cotizacion=…): la de la tienda
 * (HU-26/27) y la externa de la marca (HU-28).
 */
export const QUOTE_FILTERS = [
  "por-registrar",
  "esperando-cliente",
  "aprobadas",
  "rechazadas",
] as const;
export type QuoteFilter = (typeof QUOTE_FILTERS)[number];

/** Filtros del listado (HU-08). Valores inválidos se ignoran. */
export const orderFiltersSchema = z.object({
  query: z
    .string()
    .trim()
    .max(80)
    .transform((value) => value || undefined)
    .optional()
    .catch(undefined),
  status: z.enum(OrderStatus).optional().catch(undefined),
  type: z.enum(OrderType).optional().catch(undefined),
  branchId: z.string().min(1).optional().catch(undefined),
  /** HU-18: órdenes en ENVIADO_A_STA sin fecha de envío o ya en la marca. */
  shipment: z.enum(STA_SHIPMENT_FILTERS).optional().catch(undefined),
  /** Órdenes según su cotización: por registrar, pendiente, aprobada o rechazada. */
  quote: z.enum(QUOTE_FILTERS).optional().catch(undefined),
});

export type OrderFilters = z.infer<typeof orderFiltersSchema>;

/** Asignar o cambiar el técnico (HU-10). */
export const assignTechnicianSchema = z.object({
  technicianId: z
    .string({ error: "Elige el técnico." })
    .min(1, { error: "Elige el técnico." }),
});

/** Nota del trabajo realizado (HU-13). No se aceptan notas vacías. */
export const orderNoteSchema = z.object({
  note: requiredText("Escribe la nota del trabajo.", 2000),
});

/**
 * Cambio de estado (HU-14 y parte de la HU-17). La acción la valida la máquina
 * de estados en el servidor; `expectedStatus` es el estado que veía la persona
 * (si la orden cambió mientras tanto, se rechaza). `detailError` es el mensaje
 * cuando la acción exige texto (sale de services/order-state-machine.ts); el
 * servidor vuelve a comprobarlo con la acción y el estado reales.
 */
export function orderStatusChangeSchema(detailError: string | null) {
  return z.object({
    action: z
      .string({ error: "Elige a qué estado pasa la orden." })
      .min(1, { error: "Elige a qué estado pasa la orden." }),
    expectedStatus: z.enum(OrderStatus, {
      error: "Recarga la página e inténtalo de nuevo.",
    }),
    detail: detailError ? requiredText(detailError, 2000) : optionalText(2000),
  });
}

export type OrderStatusChangeInput = {
  action: string;
  expectedStatus: OrderStatus;
  detail: string | null;
};

/**
 * Envío del equipo al servicio técnico autorizado de la marca (HU-18,
 * criterio 1): nombre del STA de destino y fecha de envío, ambos
 * obligatorios. La fecha no puede ser futura; que no sea anterior al ingreso
 * lo comprueba el servidor con la orden.
 */
export const staShipmentSchema = z.object({
  staName: requiredText(
    "Escribe el nombre del servicio técnico autorizado.",
    120,
  ),
  staSentAt: z
    .string({ error: "Escribe la fecha de envío." })
    .trim()
    .min(1, { error: "Escribe la fecha de envío." })
    .refine(isPlainDate, { error: "Escribe una fecha válida." })
    .refine((date) => date <= todayInLima(), {
      error: "La fecha de envío no puede ser posterior a hoy.",
    }),
});

export type StaShipmentInput = z.infer<typeof staShipmentSchema>;

/** Respuestas de la marca que deja la orden lista para entrega (HU-19). */
export const STA_RETURN_RESOLUTIONS = [
  "WARRANTY_APPROVED",
  "USER_FAULT",
] as const;

/**
 * Retorno del equipo desde la marca (HU-19): la resolución y la fecha de
 * retorno, obligatorias. La fecha no puede ser futura; que no sea anterior al
 * envío lo comprueba el servidor con la orden.
 */
export const staReturnSchema = z.object({
  resolution: z.enum(STA_RETURN_RESOLUTIONS, {
    error: "Elige la respuesta de la marca.",
  }),
  returnedAt: z
    .string({ error: "Escribe la fecha de retorno." })
    .trim()
    .min(1, { error: "Escribe la fecha de retorno." })
    .refine(isPlainDate, { error: "Escribe una fecha válida." })
    .refine((date) => date <= todayInLima(), {
      error: "La fecha de retorno no puede ser posterior a hoy.",
    }),
});

export type StaReturnInput = z.infer<typeof staReturnSchema>;

export const STA_MANAGEMENT_REQUIRED = "Ingresa el monto de gestión.";

/**
 * Monto de gestión de garantía que cobra este STA: no todos tienen la misma
 * tarifa. Se pide con "Falla de usuario" y con "Cotización externa", las
 * respuestas que cobran gestión. S/ 0 exonera la gestión.
 */
const staManagementFee = amountSchema(STA_MANAGEMENT_REQUIRED);

/** "Falla de usuario" (HU-19): la respuesta, el retorno y la gestión. */
export const staUserFaultSchema = staReturnSchema.extend({
  managementFee: staManagementFee,
});

export type StaUserFaultInput = z.infer<typeof staUserFaultSchema>;

/**
 * Opciones del formulario "Respuesta de la marca": las dos de la HU-19, que
 * dejan la orden lista para entrega, la cotización externa (HU-28) y la nota
 * de crédito (HU-29).
 */
export const STA_RESPONSE_OPTIONS = [
  ...STA_RETURN_RESOLUTIONS,
  "EXTERNAL_QUOTE",
  "CREDIT_NOTE",
] as const;

export const STA_QUOTE_REQUIRED = "Ingresa el monto de la cotización.";
export const STA_QUOTE_NOT_POSITIVE =
  "El monto de la cotización debe ser mayor a S/ 0.";

/**
 * Cotización externa de la marca (HU-28, criterio 1): el monto de la
 * reparación que cotizó el STA, en céntimos y mayor a S/ 0 (una reparación
 * sin costo es "Garantía aprobada"), y la gestión que cobra el STA. El equipo
 * sigue en la marca, así que no hay fecha de retorno.
 */
export const staExternalQuoteSchema = z.object({
  amount: amountSchema(STA_QUOTE_REQUIRED).refine((cents) => cents > 0, {
    error: STA_QUOTE_NOT_POSITIVE,
  }),
  managementFee: staManagementFee,
});

export type StaExternalQuoteInput = z.output<typeof staExternalQuoteSchema>;

export const CREDIT_NOTE_TYPE_REQUIRED =
  "Elige cómo se aplica la nota de crédito.";
export const CREDIT_NOTE_PRODUCT_REQUIRED =
  "Describe el producto equivalente que recibe el cliente.";
export const CREDIT_NOTE_AMOUNT_REQUIRED = "Ingresa el saldo a favor.";
export const CREDIT_NOTE_AMOUNT_NOT_POSITIVE =
  "El saldo a favor debe ser mayor a S/ 0.";

/**
 * Nota de crédito de la marca (HU-29, criterio 2): se aplica como canje por un
 * producto equivalente (con su descripción) o como saldo a favor (con su
 * monto, en céntimos y mayor a S/ 0). El equipo no regresa, así que no hay
 * fecha de retorno.
 */
export const staCreditNoteSchema = z.discriminatedUnion(
  "creditNoteType",
  [
    z.object({
      creditNoteType: z.literal("PRODUCT_EXCHANGE"),
      product: requiredText(CREDIT_NOTE_PRODUCT_REQUIRED, 200),
    }),
    z.object({
      creditNoteType: z.literal("CREDIT_BALANCE"),
      balance: amountSchema(CREDIT_NOTE_AMOUNT_REQUIRED).refine(
        (cents) => cents > 0,
        { error: CREDIT_NOTE_AMOUNT_NOT_POSITIVE },
      ),
    }),
  ],
  { error: CREDIT_NOTE_TYPE_REQUIRED },
);

export type StaCreditNoteInput = z.output<typeof staCreditNoteSchema>;

export const ACCESSORIES_NOT_CHECKED =
  "Confirma que verificaste el equipo y los accesorios con el cliente.";

export const PAYMENT_METHOD_REQUIRED = "Elige el método de pago.";

/**
 * Registrar la entrega (HU-15) con el cobro (HU-33). `expectedStatus` es el
 * estado que veía el administrador; la verificación de accesorios es
 * obligatoria (HU-15, criterio 3). `expectedTotalCents` es el total que vio:
 * el servidor lo vuelve a calcular y, si cambió, pide revisarlo; nunca cobra
 * un monto enviado por el navegador. El método de pago se exige si el total
 * es mayor a S/ 0, lo que solo sabe el servidor (HU-33, criterios 2 y 3).
 */
export const orderDeliverySchema = z.object({
  expectedStatus: z.enum(OrderStatus, {
    error: "Recarga la página e inténtalo de nuevo.",
  }),
  accessoriesChecked: z.literal(true, { error: ACCESSORIES_NOT_CHECKED }),
  expectedTotalCents: z
    .string({ error: "Recarga la página e inténtalo de nuevo." })
    .regex(/^\d+$/, { error: "Recarga la página e inténtalo de nuevo." })
    .transform(Number),
  paymentMethod: z
    .union([z.enum(PaymentMethod), z.literal("")], {
      error: PAYMENT_METHOD_REQUIRED,
    })
    .transform((method) => method || null),
});

export type OrderDeliveryInput = z.output<typeof orderDeliverySchema>;

/**
 * Corregir los datos del equipo y la falla de una orden activa (decisión del
 * cliente posterior a docs/). Los accesorios, el estado físico, las fotos, el
 * cliente y el tipo de atención no se corrigen aquí. El motivo es obligatorio
 * y queda en el historial.
 */
export const orderEditSchema = z.object({
  equipmentTypeId: orderFields.equipmentTypeId,
  brand: orderFields.brand,
  model: orderFields.model,
  serialNumber: orderFields.serialNumber,
  reportedFault: orderFields.reportedFault,
  reason: requiredText("Escribe el motivo de la corrección.", 300),
});

export type OrderEditInput = z.infer<typeof orderEditSchema>;

/**
 * Deshacer el último cambio de estado (solo ADMIN_GENERAL, decisión del
 * cliente posterior a docs/). `expectedStatus` es el estado que veía.
 */
export const orderRevertSchema = z.object({
  expectedStatus: z.enum(OrderStatus, {
    error: "Recarga la página e inténtalo de nuevo.",
  }),
  reason: requiredText("Escribe el motivo del retroceso.", 300),
});

/** Transferir la orden a otra sucursal (HU-24): destino y motivo obligatorios. */
export const orderTransferSchema = z.object({
  toBranchId: z
    .string({ error: "Elige la sucursal de destino." })
    .min(1, { error: "Elige la sucursal de destino." }),
  reason: requiredText("Escribe el motivo de la transferencia.", 300),
});

export type OrderTransferInput = z.infer<typeof orderTransferSchema>;
