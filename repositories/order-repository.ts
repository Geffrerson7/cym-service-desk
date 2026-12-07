import { prisma } from "@/db/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type {
  Accessory,
  CustomerDocumentType,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PhysicalCondition,
  StaResolution,
  WarrantyCause,
} from "@/generated/prisma/enums";
import { formatOrderNumber } from "@/lib/order-number";
import type { OrderFilters, QuoteFilter } from "@/lib/schemas/order";

export type NewServiceOrder = {
  branchId: string;
  createdById: string;
  type: OrderType;
  status: OrderStatus;
  trackingToken: string;
  customer: {
    documentType: CustomerDocumentType;
    documentNumber: string;
    /** Nombre completo (DNI) o razón social (RUC). */
    name: string;
    whatsapp: string;
    email: string | null;
  };
  equipmentTypeId: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  reportedFault: string;
  accessories: Accessory[];
  accessoriesOther: string | null;
  physicalConditions: PhysicalCondition[];
  physicalNotes: string | null;
  photoPublicIds: string[];
  /** Fecha y hora de ingreso: la misma con la que se evaluó la garantía. */
  receivedAt: Date;
  /** Datos de compra (solo garantía, HU-16). */
  warranty: WarrantyPurchaseData | null;
  /** Paso automático desde el estado inicial (garantía vigente o vencida). */
  statusChange: { toStatus: OrderStatus; detail: string } | null;
  /** Borrador del que viene la orden: se elimina en la misma transacción. */
  draftId?: string | null;
};

export type WarrantyPurchaseData = {
  purchaseReceipt: string;
  /** Columna @db.Date (medianoche UTC del día calendario). */
  purchaseDate: Date;
  warrantyMonths: number;
  warrantyException: boolean;
};

/**
 * Crea la orden en una sola transacción:
 * 1. Incrementa el contador de la sucursal. El UPDATE bloquea la fila hasta el
 *    final de la transacción, así que dos órdenes simultáneas nunca reciben el
 *    mismo correlativo (HU-04, criterio 2). Nunca count() + 1.
 * 2. Crea o actualiza el cliente global por su documento (DNI o RUC). El
 *    documento y el nombre no cambian; solo el WhatsApp y el correo.
 * 3. Crea la orden con sus fotos y la primera entrada del historial. En
 *    garantía guarda los datos de compra y, si corresponde, el paso automático
 *    a EVALUACION_GARANTIA o EN_DIAGNOSTICO (HU-16) en el historial.
 */
export function createServiceOrder(data: NewServiceOrder) {
  return prisma.$transaction((tx) => insertServiceOrder(tx, data));
}

type Tx = Prisma.TransactionClient;

/** Pasos 1 a 3 de `createServiceOrder`, dentro de la transacción recibida. */
async function insertServiceOrder(
  tx: Tx,
  data: NewServiceOrder,
  reentry?: {
    /** Orden original; null si el reingreso no queda vinculado. */
    originalOrderId: string | null;
    /** Se agrega al detalle del registro en el historial. */
    note: string;
  },
) {
  const branch = await tx.branch.update({
    where: { id: data.branchId },
    data: { orderCounter: { increment: 1 } },
    select: { prefix: true, orderCounter: true },
  });
  const number = formatOrderNumber(branch.prefix, branch.orderCounter);

  const customer = await tx.customer.upsert({
    where: {
      documentType_documentNumber: {
        documentType: data.customer.documentType,
        documentNumber: data.customer.documentNumber,
      },
    },
    create: data.customer,
    update: {
      whatsapp: data.customer.whatsapp,
      email: data.customer.email,
    },
    select: { id: true },
  });

  // Si la orden viene de un borrador, el borrador deja de existir con ella.
  if (data.draftId) {
    await tx.orderDraft.deleteMany({ where: { id: data.draftId } });
  }

  return tx.serviceOrder.create({
    data: {
      number,
      trackingToken: data.trackingToken,
      type: data.type,
      status: data.statusChange?.toStatus ?? data.status,
      receivedAt: data.receivedAt,
      ...(data.warranty ?? {}),
      branchId: data.branchId,
      customerId: customer.id,
      createdById: data.createdById,
      equipmentTypeId: data.equipmentTypeId,
      brand: data.brand,
      model: data.model,
      serialNumber: data.serialNumber,
      reportedFault: data.reportedFault,
      accessories: data.accessories,
      accessoriesOther: data.accessoriesOther,
      physicalConditions: data.physicalConditions,
      physicalNotes: data.physicalNotes,
      ...(reentry?.originalOrderId
        ? { originalOrderId: reentry.originalOrderId, isPriority: true }
        : {}),
      photos: {
        create: data.photoPublicIds.map((publicId) => ({ publicId })),
      },
      events: {
        create: [
          {
            type: "CREATED",
            actorId: data.createdById,
            toStatus: data.status,
            detail: reentry
              ? `Orden ${number} registrada. ${reentry.note}`
              : `Orden ${number} registrada.`,
            createdAt: data.receivedAt,
          },
          // Un milisegundo después, para que el historial quede en orden.
          ...(data.statusChange
            ? [
                {
                  type: "STATUS_CHANGED" as const,
                  actorId: data.createdById,
                  fromStatus: data.status,
                  toStatus: data.statusChange.toStatus,
                  detail: data.statusChange.detail,
                  createdAt: new Date(data.receivedAt.getTime() + 1),
                },
              ]
            : []),
        ],
      },
    },
    select: { id: true, number: true },
  });
}

// ── Reingreso por garantía de servicio (HU-30) ──────────────────

/** Lo que se necesita de una orden entregada para registrar su reingreso. */
const reentrySourceSelect = {
  id: true,
  number: true,
  status: true,
  deliveredAt: true,
  branch: { select: { name: true } },
  equipmentTypeId: true,
  equipmentType: { select: { name: true } },
  brand: true,
  model: true,
  serialNumber: true,
  reportedFault: true,
  customer: {
    select: {
      documentType: true,
      documentNumber: true,
      name: true,
      whatsapp: true,
      email: true,
    },
  },
  // Cómo llegó por última vez a LISTO_PARA_ENTREGA (¿se reparó en tienda?).
  events: {
    where: { type: "STATUS_CHANGED", toStatus: "LISTO_PARA_ENTREGA" },
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { fromStatus: true },
  },
} satisfies Prisma.ServiceOrderSelect;

/** Reingresos de la orden que aún no terminan (para no duplicarlos). */
function activeReentriesSelect(finalStatuses: readonly OrderStatus[]) {
  return {
    where: { status: { notIn: [...finalStatuses] } },
    orderBy: { createdAt: "asc" },
    take: 1,
    select: { number: true },
  } satisfies Prisma.ServiceOrder$reentriesArgs;
}

/**
 * Órdenes ENTREGADO de cualquier sucursal por número exacto o por documento
 * del cliente, de la entrega más reciente a la más antigua.
 */
export function findReentryCandidates(
  search: { number: string } | { documentNumber: string },
  finalStatuses: readonly OrderStatus[],
  take: number,
) {
  return prisma.serviceOrder.findMany({
    where: {
      status: "ENTREGADO",
      ...("number" in search
        ? { number: search.number }
        : { customer: { documentNumber: search.documentNumber } }),
    },
    orderBy: { deliveredAt: "desc" },
    take,
    select: {
      ...reentrySourceSelect,
      reentries: activeReentriesSelect(finalStatuses),
    },
  });
}

export function findReentrySource(
  id: string,
  finalStatuses: readonly OrderStatus[],
) {
  return prisma.serviceOrder.findUnique({
    where: { id },
    select: {
      ...reentrySourceSelect,
      reentries: activeReentriesSelect(finalStatuses),
    },
  });
}

export type CreateReentryOutcome =
  | { ok: true; id: string; number: string }
  /** La original ya no está entregada. */
  | { ok: false; reason: "changed" }
  /** Otro reingreso de la misma original se registró mientras tanto. */
  | { ok: false; reason: "in_progress"; number: string };

/**
 * Registra la orden de reingreso. Si queda vinculada a la original, primero
 * bloquea la fila de la original (UPDATE) para que dos reingresos simultáneos
 * no pasen los dos el control de "reingreso en curso", y lo vuelve a revisar
 * dentro de la transacción.
 */
export function createReentryOrder(
  data: NewServiceOrder,
  reentry: { originalOrderId: string | null; note: string },
  finalStatuses: readonly OrderStatus[],
): Promise<CreateReentryOutcome> {
  return prisma.$transaction(async (tx) => {
    if (reentry.originalOrderId) {
      const { count } = await tx.serviceOrder.updateMany({
        where: { id: reentry.originalOrderId, status: "ENTREGADO" },
        data: { updatedAt: new Date() },
      });
      if (count === 0) return { ok: false, reason: "changed" };
      const active = await tx.serviceOrder.findFirst({
        where: {
          originalOrderId: reentry.originalOrderId,
          status: { notIn: [...finalStatuses] },
        },
        select: { number: true },
      });
      if (active) {
        return { ok: false, reason: "in_progress", number: active.number };
      }
    }
    const order = await insertServiceOrder(tx, data, reentry);
    return { ok: true, ...order };
  });
}

// ── Listado (HU-08) ─────────────────────────────────────────────

/** Alcance del rol: órdenes de una sucursal, de un técnico o todas ({}). */
export type OrderScope = { branchId?: string; technicianId?: string };

/**
 * Filtro "Cotización": la de la tienda y la externa de la marca.
 * - Por registrar: esperando aprobación y sin cotización pendiente.
 * - Esperando al cliente: la cotización (de la tienda o de la marca) espera
 *   su respuesta.
 * - Aprobadas / Rechazadas: el cliente ya respondió.
 */
const QUOTE_FILTER_WHERE: Record<QuoteFilter, Prisma.ServiceOrderWhereInput> = {
  "por-registrar": {
    status: "ESPERANDO_APROBACION",
    quotes: { none: { response: "PENDING" } },
  },
  "esperando-cliente": {
    OR: [
      {
        status: "ESPERANDO_APROBACION",
        quotes: { some: { response: "PENDING" } },
      },
      { status: "ESPERANDO_APROB_STA", staQuoteResponse: "PENDING" },
    ],
  },
  aprobadas: {
    OR: [
      { quotes: { some: { response: "APPROVED" } } },
      { staQuoteResponse: "APPROVED" },
    ],
  },
  rechazadas: {
    OR: [
      { quotes: { some: { response: "REJECTED" } } },
      { staQuoteResponse: "REJECTED" },
    ],
  },
};

function orderWhere(
  scope: OrderScope,
  filters: OrderFilters,
): Prisma.ServiceOrderWhereInput {
  const where: Prisma.ServiceOrderWhereInput = {
    ...(scope.branchId ? { branchId: scope.branchId } : {}),
    ...(scope.technicianId ? { technicianId: scope.technicianId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.type ? { type: filters.type } : {}),
  };
  // El filtro de sucursal nunca amplía el alcance del rol.
  if (filters.branchId && !scope.branchId) where.branchId = filters.branchId;

  // Los filtros se combinan con el de estado (AND).
  const and: Prisma.ServiceOrderWhereInput[] = [];
  // HU-18: en ENVIADO_A_STA, sin fecha de envío = "Por enviar"; con fecha =
  // "En la marca".
  if (filters.shipment) {
    and.push(
      { status: "ENVIADO_A_STA" },
      {
        staSentAt: filters.shipment === "por-enviar" ? null : { not: null },
      },
    );
  }
  if (filters.quote) and.push(QUOTE_FILTER_WHERE[filters.quote]);
  if (and.length > 0) where.AND = and;

  if (filters.query) {
    const query = filters.query;
    where.OR = [
      { number: { contains: query, mode: "insensitive" } },
      { customer: { documentNumber: { startsWith: query } } },
      { customer: { name: { contains: query, mode: "insensitive" } } },
    ];
  }
  return where;
}

export function countOrders(scope: OrderScope, filters: OrderFilters) {
  return prisma.serviceOrder.count({ where: orderWhere(scope, filters) });
}

/**
 * Una página del listado, de la más reciente a la más antigua (orden estable).
 * Con `priorityFirst`, las órdenes con prioridad (reingresos) van primero.
 */
export function listOrders(
  scope: OrderScope,
  filters: OrderFilters,
  page: { skip: number; take: number },
  options: { priorityFirst?: boolean } = {},
) {
  return prisma.serviceOrder.findMany({
    where: orderWhere(scope, filters),
    orderBy: [
      ...(options.priorityFirst ? [{ isPriority: "desc" as const }] : []),
      { receivedAt: "desc" },
      { id: "desc" },
    ],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      receivedAt: true,
      type: true,
      status: true,
      isPriority: true,
      reportedFault: true,
      staSentAt: true,
      branch: { select: { name: true } },
      customer: { select: { name: true } },
      equipmentType: { select: { name: true } },
      technician: { select: { name: true } },
    },
  });
}

// ── Detalle (HU-09) ─────────────────────────────────────────────

export function findOrderDetail(id: string) {
  return prisma.serviceOrder.findUnique({
    where: { id },
    select: {
      id: true,
      number: true,
      trackingToken: true,
      type: true,
      status: true,
      receivedAt: true,
      branchId: true,
      technicianId: true,
      brand: true,
      model: true,
      serialNumber: true,
      reportedFault: true,
      accessories: true,
      accessoriesOther: true,
      physicalConditions: true,
      physicalNotes: true,
      equipmentTypeId: true,
      deliveredAt: true,
      purchaseReceipt: true,
      purchaseDate: true,
      warrantyMonths: true,
      warrantyException: true,
      warrantyCause: true,
      warrantyCauseReason: true,
      staName: true,
      staSentAt: true,
      staResolution: true,
      staReturnedAt: true,
      staQuoteAmount: true,
      staQuoteResponse: true,
      staQuoteRespondedAt: true,
      managementFeeOverride: true,
      creditNoteType: true,
      creditNoteProduct: true,
      creditNoteAmount: true,
      isPriority: true,
      // Cobro al entregar (HU-33).
      paidAmount: true,
      paymentMethod: true,
      paidAt: true,
      paidBranch: { select: { name: true } },
      paymentTakenBy: { select: { name: true } },
      originalOrder: { select: { id: true, number: true, branchId: true } },
      reentries: {
        orderBy: { createdAt: "asc" },
        select: { id: true, number: true, branchId: true },
      },
      branch: {
        select: {
          name: true,
          address: true,
          whatsapp: true,
          openingSchedule: true,
        },
      },
      customer: {
        select: {
          name: true,
          documentType: true,
          documentNumber: true,
          whatsapp: true,
          email: true,
        },
      },
      equipmentType: { select: { name: true } },
      technician: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
      photos: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, publicId: true },
      },
      events: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          type: true,
          detail: true,
          fromStatus: true,
          toStatus: true,
          createdAt: true,
          actor: { select: { name: true } },
        },
      },
    },
  });
}

// ── Consulta del cliente por su enlace (HU-20) ──────────────────

/**
 * Lo que muestra la consulta de seguimiento y el documento del titular, que
 * el servicio usa solo para comparar (nunca se envía al navegador).
 */
export function findOrderByTrackingToken(trackingToken: string) {
  return prisma.serviceOrder.findUnique({
    where: { trackingToken },
    select: {
      id: true,
      number: true,
      status: true,
      receivedAt: true,
      brand: true,
      model: true,
      staSentAt: true,
      staQuoteAmount: true,
      staQuoteResponse: true,
      staQuoteRespondedAt: true,
      diagnosisFeeOverride: true,
      managementFeeOverride: true,
      equipmentType: { select: { name: true } },
      customer: { select: { documentNumber: true } },
      branch: {
        select: {
          name: true,
          address: true,
          whatsapp: true,
          openingSchedule: true,
        },
      },
    },
  });
}

/**
 * Lo necesario para la cotización imprimible del personal: permisos, cliente,
 * equipo, sucursal y la cotización externa de la marca con las tarifas de la orden.
 */
export function findOrderForQuoteDocument(id: string) {
  return prisma.serviceOrder.findUnique({
    where: { id },
    select: {
      id: true,
      number: true,
      branchId: true,
      technicianId: true,
      trackingToken: true,
      brand: true,
      model: true,
      serialNumber: true,
      staQuoteAmount: true,
      staQuoteResponse: true,
      staQuoteRespondedAt: true,
      diagnosisFeeOverride: true,
      managementFeeOverride: true,
      equipmentType: { select: { name: true } },
      customer: {
        select: { name: true, documentType: true, documentNumber: true },
      },
      branch: {
        select: {
          name: true,
          address: true,
          whatsapp: true,
          openingSchedule: true,
        },
      },
    },
  });
}

/** Lo mínimo para decidir permisos y reglas de una acción sobre la orden. */
export function findOrderForUpdate(id: string) {
  return prisma.serviceOrder.findUnique({
    where: { id },
    select: {
      id: true,
      number: true,
      type: true,
      status: true,
      receivedAt: true,
      branchId: true,
      technicianId: true,
      technician: { select: { name: true } },
      branch: { select: { name: true } },
    },
  });
}

/** Datos corregibles de la orden, con el nombre del tipo de equipo. */
export function findOrderForEdit(id: string) {
  return prisma.serviceOrder.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      branchId: true,
      technicianId: true,
      equipmentTypeId: true,
      brand: true,
      model: true,
      serialNumber: true,
      reportedFault: true,
      equipmentType: { select: { name: true } },
    },
  });
}

// ── Asignación de técnico (HU-10) ───────────────────────────────

/**
 * Asigna el técnico (y cambia el estado si corresponde) solo si la orden sigue
 * como se leyó: evita pisar un cambio hecho al mismo tiempo por otra persona.
 * El historial se escribe en la misma transacción. false si la orden cambió.
 */
export function assignTechnician(data: {
  orderId: string;
  actorId: string;
  expected: { status: OrderStatus; technicianId: string | null };
  technicianId: string;
  toStatus: OrderStatus;
  detail: string;
  /** Texto de la entrada de cambio de estado, si el estado cambia. */
  statusDetail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: data.expected.status,
        technicianId: data.expected.technicianId,
      },
      data: { technicianId: data.technicianId, status: data.toStatus },
    });
    if (count === 0) return false;

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "TECHNICIAN_ASSIGNED",
        actorId: data.actorId,
        detail: data.detail,
      },
    });
    if (data.toStatus !== data.expected.status) {
      await tx.orderEvent.create({
        data: {
          orderId: data.orderId,
          type: "STATUS_CHANGED",
          actorId: data.actorId,
          fromStatus: data.expected.status,
          toStatus: data.toStatus,
          detail: data.statusDetail,
        },
      });
    }
    return true;
  });
}

// ── Transferencia entre sucursales (HU-24) ─────────────────────

export type TransferOutcome = "ok" | "changed" | "branch_inactive";

/**
 * Pasa la orden a la sucursal de destino y la deja sin técnico, solo si sigue
 * en la sucursal, el estado y con el técnico que se leyeron. Conserva número,
 * estado, token e historial. El historial se escribe en la misma transacción.
 */
export function transferOrder(data: {
  orderId: string;
  actorId: string;
  expected: {
    branchId: string;
    status: OrderStatus;
    technicianId: string | null;
  };
  toBranchId: string;
  detail: string;
}): Promise<TransferOutcome> {
  return prisma.$transaction(async (tx) => {
    // La sucursal de destino se vuelve a leer aquí por si la desactivaron.
    const destination = await tx.branch.findFirst({
      where: { id: data.toBranchId, isActive: true },
      select: { id: true },
    });
    if (!destination) return "branch_inactive";

    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        branchId: data.expected.branchId,
        status: data.expected.status,
        technicianId: data.expected.technicianId,
      },
      data: { branchId: data.toBranchId, technicianId: null },
    });
    if (count === 0) return "changed";

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "TRANSFERRED",
        actorId: data.actorId,
        fromBranchId: data.expected.branchId,
        toBranchId: data.toBranchId,
        detail: data.detail,
      },
    });
    return "ok";
  });
}

// ── Notas del trabajo (HU-13) ───────────────────────────────────

/** Agrega una nota al historial. El historial solo se inserta: nunca se edita ni se borra. */
export async function addOrderNote(data: {
  orderId: string;
  actorId: string;
  note: string;
}) {
  await prisma.orderEvent.create({
    data: {
      orderId: data.orderId,
      type: "NOTE_ADDED",
      actorId: data.actorId,
      detail: data.note,
    },
  });
}

// ── Tablero del técnico y cambio de estado (HU-14) ──────────────

/** Tope de seguridad: un técnico no tiene tantas órdenes activas a la vez. */
export const BOARD_LIMIT = 300;

/**
 * Órdenes activas de un técnico para el tablero: prioridad primero y, dentro
 * de cada grupo, la que llegó antes (orden estable, termina en id).
 */
export function listBoardOrders(
  technicianId: string,
  finalStatuses: readonly OrderStatus[],
) {
  return prisma.serviceOrder.findMany({
    where: { technicianId, status: { notIn: [...finalStatuses] } },
    orderBy: [{ isPriority: "desc" }, { receivedAt: "asc" }, { id: "asc" }],
    take: BOARD_LIMIT,
    select: {
      id: true,
      number: true,
      type: true,
      status: true,
      isPriority: true,
      reportedFault: true,
      equipmentType: { select: { name: true } },
    },
  });
}

/**
 * Cambia el estado solo si la orden sigue como se leyó (mismo estado y mismo
 * técnico): evita pisar un cambio hecho al mismo tiempo por otra persona.
 * El historial se escribe en la misma transacción. false si la orden cambió.
 */
export function changeOrderStatus(data: {
  orderId: string;
  actorId: string;
  expected: { status: OrderStatus; technicianId: string | null };
  toStatus: OrderStatus;
  detail: string;
  /** Solo en la evaluación de garantía (HU-17): causa y motivo. */
  warrantyCause?: { cause: WarrantyCause; reason: string };
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: data.expected.status,
        technicianId: data.expected.technicianId,
      },
      data: {
        status: data.toStatus,
        ...(data.warrantyCause
          ? {
              warrantyCause: data.warrantyCause.cause,
              warrantyCauseReason: data.warrantyCause.reason,
            }
          : {}),
      },
    });
    if (count === 0) return false;

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STATUS_CHANGED",
        actorId: data.actorId,
        fromStatus: data.expected.status,
        toStatus: data.toStatus,
        detail: data.detail,
      },
    });
    return true;
  });
}

// ── Entrega (HU-15) ─────────────────────────────────────────────

/**
 * Registra la entrega solo si la orden sigue en el estado que vio el
 * administrador. Apaga la prioridad (un reingreso entregado ya no va primero)
 * y escribe el historial en la misma transacción. false si la orden cambió.
 */
export function deliverOrder(data: {
  orderId: string;
  actorId: string;
  expectedStatus: OrderStatus;
  toStatus: OrderStatus;
  deliveredAt: Date;
  /** Cobro al entregar (HU-33): el total de la liquidación. */
  payment: {
    /** Monto en soles como texto decimal ("330.00"). */
    amount: string;
    /** null si el total es S/ 0 (no se pide método). */
    method: PaymentMethod | null;
    branchId: string;
  };
  deliveryDetail: string;
  /** Detalle del cobro para el historial; null si no hubo cobro. */
  paymentDetail: string | null;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: { id: data.orderId, status: data.expectedStatus },
      data: {
        status: data.toStatus,
        deliveredAt: data.deliveredAt,
        isPriority: false,
        paidAmount: data.payment.amount,
        paymentMethod: data.payment.method,
        paidAt: data.deliveredAt,
        paidBranchId: data.payment.branchId,
        paymentTakenById: data.actorId,
      },
    });
    if (count === 0) return false;

    if (data.paymentDetail) {
      await tx.orderEvent.create({
        data: {
          orderId: data.orderId,
          type: "PAYMENT_RECORDED",
          actorId: data.actorId,
          detail: data.paymentDetail,
          createdAt: data.deliveredAt,
        },
      });
    }
    // Un milisegundo después, para que el historial quede en orden.
    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "DELIVERED",
        actorId: data.actorId,
        fromStatus: data.expectedStatus,
        toStatus: data.toStatus,
        detail: data.deliveryDetail,
        createdAt: new Date(data.deliveredAt.getTime() + 1),
      },
    });
    return true;
  });
}

// ── Corrección de datos de la orden ─────────────────────────────

export type OrderEditableFields = {
  equipmentTypeId: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  reportedFault: string;
};

/**
 * Corrige los datos del equipo y la falla solo si la orden sigue activa y con
 * los mismos valores que se leyeron (evita pisar otra corrección simultánea).
 * El historial se escribe en la misma transacción. false si la orden cambió.
 */
export function updateOrderDetails(data: {
  orderId: string;
  actorId: string;
  finalStatuses: readonly OrderStatus[];
  expected: OrderEditableFields;
  changes: OrderEditableFields;
  detail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: { notIn: [...data.finalStatuses] },
        ...data.expected,
      },
      data: data.changes,
    });
    if (count === 0) return false;

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "DETAILS_UPDATED",
        actorId: data.actorId,
        detail: data.detail,
      },
    });
    return true;
  });
}

// ── Datos de compra de una orden de garantía (HU-16) ────────────

/**
 * Guarda los datos de compra y aplica el paso desde INGRESADO_GARANTIA solo si
 * la orden sigue en ese estado. Historial en la misma transacción. false si la
 * orden cambió.
 */
export function registerWarrantyPurchase(data: {
  orderId: string;
  actorId: string;
  warranty: WarrantyPurchaseData;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  detail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: { id: data.orderId, type: "WARRANTY", status: data.fromStatus },
      data: { ...data.warranty, status: data.toStatus },
    });
    if (count === 0) return false;

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STATUS_CHANGED",
        actorId: data.actorId,
        fromStatus: data.fromStatus,
        toStatus: data.toStatus,
        detail: data.detail,
      },
    });
    return true;
  });
}

// ── Envío al servicio técnico autorizado de la marca (HU-18) ────

/** Datos de la orden para registrar o corregir el envío a la marca. */
export function findOrderForShipment(id: string) {
  return prisma.serviceOrder.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      receivedAt: true,
      branchId: true,
      staName: true,
      staSentAt: true,
      managementFeeOverride: true,
    },
  });
}

/**
 * Guarda el STA de destino y la fecha de envío sin cambiar el estado, solo si
 * la orden sigue en ENVIADO_A_STA con los datos de envío que vio el
 * administrador (evita pisar una corrección simultánea). El historial
 * (STA_SENT) va en la misma transacción. false si la orden cambió.
 */
export function registerStaShipment(data: {
  orderId: string;
  actorId: string;
  expected: { staName: string | null; staSentAt: Date | null };
  staName: string;
  staSentAt: Date;
  detail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: "ENVIADO_A_STA",
        staName: data.expected.staName,
        staSentAt: data.expected.staSentAt,
      },
      data: { staName: data.staName, staSentAt: data.staSentAt },
    });
    if (count === 0) return false;

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STA_SENT",
        actorId: data.actorId,
        detail: data.detail,
      },
    });
    return true;
  });
}

/**
 * Monto de gestión que cobra el STA: queda como la gestión propia de la orden
 * (`managementFeeOverride`). `adjustedDetail` es el ajuste de tarifa para el
 * historial (TARIFF_ADJUSTED), o null si el monto no cambió.
 */
export type StaManagementFee = {
  /** Monto en soles como texto decimal ("50.00"). */
  amount: string;
  adjustedDetail: string | null;
};

/**
 * Registra la respuesta de la marca y el retorno del equipo (HU-19) solo si la
 * orden sigue en ENVIADO_A_STA con el envío que vio el administrador: cambia
 * el estado y guarda la resolución y la fecha. El historial (STA_RESOLVED, con
 * los estados anterior y nuevo) va en la misma transacción. false si la orden
 * cambió.
 */
export function registerStaReturn(data: {
  orderId: string;
  actorId: string;
  expectedSentAt: Date;
  resolution: StaResolution;
  returnedAt: Date;
  toStatus: OrderStatus;
  detail: string;
  /** Gestión que cobra el STA (falla de usuario); null si no se cobra. */
  management: StaManagementFee | null;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: "ENVIADO_A_STA",
        staSentAt: data.expectedSentAt,
      },
      data: {
        status: data.toStatus,
        staResolution: data.resolution,
        staReturnedAt: data.returnedAt,
        ...(data.management
          ? { managementFeeOverride: data.management.amount }
          : {}),
      },
    });
    if (count === 0) return false;

    if (data.management?.adjustedDetail) {
      await tx.orderEvent.create({
        data: {
          orderId: data.orderId,
          type: "TARIFF_ADJUSTED",
          actorId: data.actorId,
          detail: data.management.adjustedDetail,
        },
      });
    }

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STA_RESOLVED",
        actorId: data.actorId,
        fromStatus: "ENVIADO_A_STA",
        toStatus: data.toStatus,
        detail: data.detail,
      },
    });
    return true;
  });
}

// ── Cotización externa de la marca (HU-28) ──────────────────────

/**
 * Registra la cotización externa de la marca solo si la orden sigue en
 * ENVIADO_A_STA con el envío que vio el administrador: cambia el estado,
 * guarda el monto y deja la respuesta del cliente pendiente. El historial
 * (STA_RESOLVED, con los estados anterior y nuevo) va en la misma
 * transacción. false si la orden cambió.
 */
export function registerStaExternalQuote(data: {
  orderId: string;
  actorId: string;
  expectedSentAt: Date;
  /** Monto en soles como texto decimal ("350.00"). */
  amount: string;
  toStatus: OrderStatus;
  detail: string;
  /** Gestión que cobra el STA. */
  management: StaManagementFee;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: "ENVIADO_A_STA",
        staSentAt: data.expectedSentAt,
      },
      data: {
        status: data.toStatus,
        staResolution: "EXTERNAL_QUOTE",
        staQuoteAmount: data.amount,
        staQuoteResponse: "PENDING",
        staQuoteRespondedAt: null,
        managementFeeOverride: data.management.amount,
      },
    });
    if (count === 0) return false;

    if (data.management.adjustedDetail) {
      await tx.orderEvent.create({
        data: {
          orderId: data.orderId,
          type: "TARIFF_ADJUSTED",
          actorId: data.actorId,
          detail: data.management.adjustedDetail,
        },
      });
    }

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STA_RESOLVED",
        actorId: data.actorId,
        fromStatus: "ENVIADO_A_STA",
        toStatus: data.toStatus,
        detail: data.detail,
      },
    });
    return true;
  });
}

// ── Nota de crédito de la marca (HU-29) ─────────────────────────

/**
 * Registra la nota de crédito de la marca solo si la orden sigue en
 * ENVIADO_A_STA con el envío que vio el administrador: cierra la orden y
 * guarda cómo se aplica (canje con su producto o saldo a favor con su monto).
 * El historial (STA_RESOLVED, con los estados anterior y nuevo) va en la
 * misma transacción. false si la orden cambió.
 */
export function registerStaCreditNote(data: {
  orderId: string;
  actorId: string;
  expectedSentAt: Date;
  toStatus: OrderStatus;
  creditNote:
    | { type: "PRODUCT_EXCHANGE"; product: string }
    | {
        type: "CREDIT_BALANCE";
        /** Monto en soles como texto decimal ("1200.00"). */
        amount: string;
      };
  detail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: "ENVIADO_A_STA",
        staSentAt: data.expectedSentAt,
      },
      data: {
        status: data.toStatus,
        staResolution: "CREDIT_NOTE",
        creditNoteType: data.creditNote.type,
        creditNoteProduct:
          data.creditNote.type === "PRODUCT_EXCHANGE"
            ? data.creditNote.product
            : null,
        creditNoteAmount:
          data.creditNote.type === "CREDIT_BALANCE"
            ? data.creditNote.amount
            : null,
      },
    });
    if (count === 0) return false;

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STA_RESOLVED",
        actorId: data.actorId,
        fromStatus: "ENVIADO_A_STA",
        toStatus: data.toStatus,
        detail: data.detail,
      },
    });
    return true;
  });
}

export type RespondStaQuoteOutcome = "ok" | "answered" | "changed";

/**
 * Guarda la respuesta del cliente a la cotización de la marca solo si la
 * orden sigue en ESPERANDO_APROB_STA con la respuesta pendiente (una sola
 * vez, aunque lleguen dos envíos a la vez). El historial (respuesta y cambio
 * de estado, sin usuario: lo hizo el cliente) va en la misma transacción.
 */
export async function respondToStaQuote(data: {
  orderId: string;
  toStatus: OrderStatus;
  response: "APPROVED" | "REJECTED";
  detail: string;
  statusDetail: string;
}): Promise<RespondStaQuoteOutcome> {
  const saved = await prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: {
        id: data.orderId,
        status: "ESPERANDO_APROB_STA",
        staQuoteResponse: "PENDING",
      },
      data: {
        status: data.toStatus,
        staQuoteResponse: data.response,
        staQuoteRespondedAt: new Date(),
      },
    });
    if (count === 0) return false;

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type:
          data.response === "APPROVED" ? "QUOTE_APPROVED" : "QUOTE_REJECTED",
        detail: data.detail,
      },
    });
    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STATUS_CHANGED",
        fromStatus: "ESPERANDO_APROB_STA",
        toStatus: data.toStatus,
        detail: data.statusDetail,
      },
    });
    return true;
  });
  if (saved) return "ok";

  const current = await prisma.serviceOrder.findUnique({
    where: { id: data.orderId },
    select: { staQuoteResponse: true },
  });
  return current?.staQuoteResponse === "APPROVED" ||
    current?.staQuoteResponse === "REJECTED"
    ? "answered"
    : "changed";
}

// ── Deshacer el último cambio de estado (ADMIN_GENERAL) ─────────

/** Eventos del historial que cambian el estado, en orden cronológico. */
export function listStatusEvents(orderId: string) {
  return prisma.orderEvent.findMany({
    where: {
      orderId,
      type: {
        in: [
          "CREATED",
          "STATUS_CHANGED",
          "DELIVERED",
          "STA_RESOLVED",
          "STATUS_REVERTED",
        ],
      },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { type: true, toStatus: true },
  });
}

/**
 * Vuelve la orden al estado anterior solo si sigue en el estado que se leyó,
 * limpia los datos del paso deshecho y escribe el historial en la misma
 * transacción. false si la orden cambió.
 */
export function revertOrderStatus(data: {
  orderId: string;
  actorId: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  cleanup: Prisma.ServiceOrderUncheckedUpdateManyInput;
  /** Borra las líneas de la liquidación (HU-31). */
  clearSettlement: boolean;
  detail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceOrder.updateMany({
      where: { id: data.orderId, status: data.fromStatus },
      data: { ...data.cleanup, status: data.toStatus },
    });
    if (count === 0) return false;

    if (data.clearSettlement) {
      await tx.settlementItem.deleteMany({ where: { orderId: data.orderId } });
    }

    await tx.orderEvent.create({
      data: {
        orderId: data.orderId,
        type: "STATUS_REVERTED",
        actorId: data.actorId,
        fromStatus: data.fromStatus,
        toStatus: data.toStatus,
        detail: data.detail,
      },
    });
    return true;
  });
}
