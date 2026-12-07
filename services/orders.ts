// Órdenes de servicio: registro (HU-04 a HU-07), listado (HU-08),
// detalle (HU-09), asignación de técnico (HU-10), notas (HU-13), cambio de
// estado con el tablero del técnico (HU-14) y entrega (HU-15).
// Permisos y reglas SIEMPRE aquí; la interfaz solo oculta o deshabilita.

import type {
  Accessory,
  CustomerDocumentType,
  OrderEventType,
  OrderStatus,
  OrderType,
  PhysicalCondition,
  QuoteResponse,
  WarrantyCause,
} from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { validateEvidencePhotos } from "@/lib/image-validation";
import { centsToDecimalString, decimalToCents, formatPEN } from "@/lib/money";
import {
  CREDIT_NOTE_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  STA_RESOLUTION_LABELS,
  type StaShipmentState,
  WARRANTY_CAUSE_LABELS,
} from "@/lib/order-labels";
import { generateTrackingToken, trackingPath } from "@/lib/order-number";
import { PAGE_SIZE, type Paginated, paginate } from "@/lib/pagination";
import { type DaySchedule, parseStoredSchedule } from "@/lib/schedule";
import {
  dbDateToPlainDate,
  formatPlainDate,
  type PlainDate,
  plainDateToDbDate,
  todayInLima,
  toLimaPlainDate,
} from "@/lib/dates";
import type {
  OrderCreateInput,
  OrderEditInput,
  OrderDeliveryInput,
  OrderFilters,
  OrderReentryInput,
  OrderStatusChangeInput,
  OrderTransferInput,
  ReentrySearch,
  StaCreditNoteInput,
  StaExternalQuoteInput,
  StaReturnInput,
  StaShipmentInput,
  StaUserFaultInput,
  WarrantyPurchaseInput,
} from "@/lib/schemas/order";
import {
  PAYMENT_METHOD_REQUIRED,
  STA_MANAGEMENT_REQUIRED,
} from "@/lib/schemas/order";
import * as branchRepository from "@/repositories/branch-repository";
import * as customerRepository from "@/repositories/customer-repository";
import * as equipmentTypeRepository from "@/repositories/equipment-type-repository";
import * as orderRepository from "@/repositories/order-repository";
import * as staffRepository from "@/repositories/staff-repository";
import type { SessionUser } from "@/services/auth";
import {
  canCreateOrders,
  canViewOrder,
  checkOrderAdminMutation,
  DEMO_READ_ONLY,
  FORBIDDEN,
  orderScopeFor,
} from "@/services/authorization";
import {
  deleteImage,
  evidenceUrl,
  isMediaConfigured,
  uploadImage,
} from "@/services/media";
import {
  actorForRole,
  FINAL_STATUS_LIST,
  getAvailableActions,
  isActiveStatus,
  parseTransitionAction,
  resolveTransition,
  targetStatusesFor,
  type Transition,
  type TransitionAction,
} from "@/services/order-state-machine";
import { findOfficialName } from "@/services/decolecta";
import { usableDraftId } from "@/services/order-drafts";
import { getGlobalTariffs } from "@/services/settings";
import { getChargesForDelivery } from "@/services/work-settlement";
import {
  clearsSettlement,
  previousStatus,
  revertCleanup,
  revertEffect,
} from "@/services/status-revert";
import {
  decideWarrantyIntake,
  evaluateProductWarranty,
  evaluateServiceWarranty,
} from "@/services/warranty";

export const MEDIA_UNAVAILABLE =
  "La subida de fotos no está disponible en este momento. Quita las fotos para guardar la orden.";
export const ORDER_CHANGED =
  "La orden cambió mientras la editabas. Recarga la página e inténtalo de nuevo.";
const BRANCH_REQUIRED = "Elige la sucursal.";
const BRANCH_NOT_ACTIVE = "Elige una sucursal activa.";
const EQUIPMENT_TYPE_INVALID = "Elige un tipo de equipo de la lista.";
const ORDER_NOT_FOUND = "La orden no existe.";
const EVIDENCE_FOLDER = "cym/evidence";

/** Estado inicial según el tipo de atención (HU-04, criterio 4). */
export const INITIAL_STATUS: Record<OrderType, OrderStatus> = {
  SERVICE: "INGRESADO",
  WARRANTY: "INGRESADO_GARANTIA",
};

function checkCreateOrder(user: SessionUser): string | null {
  if (user.role === "DEMO") return DEMO_READ_ONLY;
  if (!canCreateOrders(user.role)) return FORBIDDEN;
  if (user.role === "ADMIN_SUCURSAL" && !user.branchId) return FORBIDDEN;
  return null;
}

// ── Formulario de registro ─────────────────────────────────────

export type OrderFormOptions = {
  equipmentTypes: { id: string; name: string }[];
  /** Solo para el ADMIN_GENERAL (y DEMO): elige la sucursal. */
  branches: { id: string; name: string }[] | null;
  /** Para el ADMIN_SUCURSAL: la orden queda en su sucursal. */
  fixedBranchName: string | null;
};

/** Opciones del formulario. null si el rol no registra órdenes (técnico). */
export async function getOrderFormOptions(
  user: SessionUser,
): Promise<OrderFormOptions | null> {
  if (!canCreateOrders(user.role) && user.role !== "DEMO") return null;
  const equipmentTypes =
    await equipmentTypeRepository.listActiveEquipmentTypes();
  if (user.role === "ADMIN_SUCURSAL") {
    return {
      equipmentTypes,
      branches: null,
      fixedBranchName: user.branchName,
    };
  }
  const branches = await branchRepository.listBranchOptions();
  return {
    equipmentTypes,
    branches: branches
      .filter((branch) => branch.isActive)
      .map(({ id, name }) => ({ id, name })),
    fixedBranchName: null,
  };
}

export type CustomerMatch =
  /** Cliente ya registrado en la empresa: nombre, WhatsApp y correo. */
  | {
      source: "customer";
      name: string;
      whatsapp: string;
      email: string | null;
    }
  /** Cliente nuevo: nombre (RENIEC) o razón social (SUNAT) oficial. */
  | { source: "official"; name: string };

/**
 * Datos para autocompletar al escribir el DNI o RUC:
 * 1. Cliente ya registrado, en cualquier sucursal (HU-05, criterio 5).
 * 2. Si no existe, el nombre según RENIEC (DNI) o la razón social según SUNAT
 *    (RUC), con Decolecta. null si no se encuentra.
 */
export async function lookupCustomer(
  user: SessionUser,
  documentType: CustomerDocumentType,
  documentNumber: string,
): Promise<ActionResult<CustomerMatch | null>> {
  // Lectura: DEMO puede consultar; el técnico no accede a datos de clientes.
  if (!canCreateOrders(user.role) && user.role !== "DEMO") {
    return fail(FORBIDDEN);
  }
  const customer = await customerRepository.findCustomerByDocument(
    documentType,
    documentNumber,
  );
  if (customer) return ok({ source: "customer", ...customer });

  // La demo usa datos ficticios: nunca consulta personas ni empresas reales.
  if (user.role === "DEMO") return ok(null);
  const name = await findOfficialName(documentType, documentNumber);
  return ok(name ? { source: "official", name } : null);
}

// ── Registro (HU-04 a HU-07) ───────────────────────────────────

export async function createOrder(
  user: SessionUser,
  input: OrderCreateInput,
  photos: readonly Uint8Array[],
  /** Borrador que se está continuando (se elimina con la orden). */
  draftId?: string,
): Promise<ActionResult<{ id: string; number: string }>> {
  const denied = checkCreateOrder(user);
  if (denied) return fail(denied);

  const intake = await checkIntakeBranch(user, input.branchId);
  if (!intake.ok) return intake;
  const branchId = intake.data;

  const equipmentType = await equipmentTypeRepository.findEquipmentType(
    input.equipmentTypeId,
  );
  if (!equipmentType?.isActive) {
    return fail(EQUIPMENT_TYPE_INVALID, {
      equipmentTypeId: EQUIPMENT_TYPE_INVALID,
    });
  }

  // HU-16: en garantía se evalúa la vigencia con la fecha de ingreso.
  const receivedAt = new Date();
  const warrantyStep =
    input.type === "WARRANTY" && input.warranty
      ? resolveWarrantyStep(INITIAL_STATUS.WARRANTY, input.warranty, receivedAt)
      : null;
  if (warrantyStep && !warrantyStep.ok) {
    return fail(warrantyStep.error, warrantyStep.fieldErrors);
  }
  if (input.type === "WARRANTY" && !warrantyStep) {
    return fail(INVALID_WARRANTY_DATA);
  }

  const photoError = checkIntakePhotos(photos);
  if (photoError) return photoError;

  // Las fotos se suben antes de la transacción; si la orden no se guarda, se borran.
  const photoPublicIds: string[] = [];
  try {
    for (const bytes of photos) {
      photoPublicIds.push(await uploadImage(bytes, EVIDENCE_FOLDER));
    }
    const order = await orderRepository.createServiceOrder({
      branchId,
      createdById: user.id,
      type: input.type,
      status: INITIAL_STATUS[input.type],
      trackingToken: generateTrackingToken(),
      customer: {
        documentType: input.documentType,
        documentNumber: input.documentNumber,
        name: input.name,
        whatsapp: input.whatsapp,
        email: input.email,
      },
      equipmentTypeId: input.equipmentTypeId,
      brand: input.brand,
      model: input.model,
      serialNumber: input.serialNumber,
      reportedFault: input.reportedFault,
      accessories: input.accessories,
      accessoriesOther: input.accessoriesOther,
      physicalConditions: input.physicalConditions,
      physicalNotes: input.physicalNotes,
      photoPublicIds,
      receivedAt,
      warranty: warrantyStep?.ok ? warrantyStep.warranty : null,
      statusChange: warrantyStep?.ok
        ? { toStatus: warrantyStep.toStatus, detail: warrantyStep.detail }
        : null,
      draftId: await usableDraftId(user, draftId, "NEW_ORDER"),
    });
    return ok(order);
  } catch (error) {
    await deleteUploaded(photoPublicIds, user.id);
    throw error;
  }
}

/**
 * Sucursal donde se registra el ingreso: el ADMIN_SUCURSAL, siempre en la
 * suya (nunca se confía en la del navegador); el ADMIN_GENERAL elige una
 * sucursal activa.
 */
async function checkIntakeBranch(
  user: SessionUser,
  inputBranchId: string | undefined,
): Promise<ActionResult<string>> {
  const branchId =
    user.role === "ADMIN_SUCURSAL" ? user.branchId : inputBranchId;
  if (!branchId) {
    return fail(BRANCH_REQUIRED, { branchId: BRANCH_REQUIRED });
  }
  const branch = await branchRepository.findBranchById(branchId);
  if (!branch?.isActive) {
    return fail(BRANCH_NOT_ACTIVE, { branchId: BRANCH_NOT_ACTIVE });
  }
  return ok(branchId);
}

/** Fotos del ingreso: tipo, tamaño y cantidad, y Cloudinary configurado. */
function checkIntakePhotos(
  photos: readonly Uint8Array[],
): ActionResult<never> | null {
  const photoCheck = validateEvidencePhotos(photos);
  if (!photoCheck.ok) {
    return fail(photoCheck.error, { photos: photoCheck.error });
  }
  if (photos.length > 0 && !isMediaConfigured()) {
    return fail(MEDIA_UNAVAILABLE, { photos: MEDIA_UNAVAILABLE });
  }
  return null;
}

// ── Reingreso por garantía de servicio (HU-30) ─────────────────

export const REENTRY_NOT_FOUND =
  "No hay órdenes entregadas con ese número o documento.";
export const REENTRY_NOT_DELIVERED =
  "Solo se registra el reingreso de una orden entregada.";
export const REENTRY_NOT_REPAIRED =
  "Esta orden no tuvo una reparación en tienda: no tiene garantía de servicio.";
export const REENTRY_OUT_OF_WARRANTY =
  "Fuera del plazo de garantía de servicio";

/** Resultados como máximo de una búsqueda por documento. */
const REENTRY_SEARCH_LIMIT = 10;

/**
 * Pasos que cuentan como reparación en tienda: "Trabajo terminado" desde
 * EN_REPARACION o "Solucionado" desde un reingreso. "Sin solución", la
 * cotización rechazada y la garantía de la marca no dan garantía de servicio.
 */
const REPAIRED_FROM: ReadonlySet<OrderStatus> = new Set([
  "EN_REPARACION",
  "REINGRESO_GARANTIA_SERV",
]);

export type ReentryEligibility =
  /** Dentro del plazo: REINGRESO_GARANTIA_SERV, con prioridad (criterio 2). */
  | { kind: "WITHIN"; expiresOn: string; daysSinceDelivery: number }
  /** Pasado el plazo: orden normal en INGRESADO (criterio 3). */
  | { kind: "EXPIRED"; expiredOn: string }
  | { kind: "NOT_REPAIRED" }
  /** Ya tiene un reingreso que todavía no se entrega. */
  | { kind: "IN_PROGRESS"; reentryNumber: string };

export type ReentryCandidate = {
  id: string;
  number: string;
  branchName: string;
  equipment: string;
  customerName: string;
  deliveredOn: string;
  eligibility: ReentryEligibility;
  /** Datos con los que se abre el formulario; null si no se puede elegir. */
  source: {
    customer: {
      documentType: CustomerDocumentType;
      documentNumber: string;
      name: string;
      whatsapp: string;
    };
    serialNumber: string | null;
    reportedFault: string;
  } | null;
};

type ReentrySource = NonNullable<
  Awaited<ReturnType<typeof orderRepository.findReentrySource>>
>;

function describeEquipment(order: {
  equipmentType: { name: string };
  brand: string | null;
  model: string | null;
}): string {
  return [order.equipmentType.name, order.brand, order.model]
    .filter(Boolean)
    .join(" ");
}

function reentryEligibility(
  order: ReentrySource,
  warrantyDays: number,
  reentryOn: PlainDate,
): ReentryEligibility {
  const active = order.reentries[0];
  if (active) return { kind: "IN_PROGRESS", reentryNumber: active.number };
  const lastReady = order.events[0];
  if (!lastReady?.fromStatus || !REPAIRED_FROM.has(lastReady.fromStatus)) {
    return { kind: "NOT_REPAIRED" };
  }
  const deliveredOn = toLimaPlainDate(order.deliveredAt ?? new Date());
  const warranty = evaluateServiceWarranty({
    deliveredOn,
    reentryOn,
    warrantyDays,
  });
  return warranty.isWithin
    ? {
        kind: "WITHIN",
        expiresOn: formatPlainDate(warranty.expiresOn),
        daysSinceDelivery: warranty.daysSinceDelivery,
      }
    : { kind: "EXPIRED", expiredOn: formatPlainDate(warranty.expiresOn) };
}

/**
 * Busca la orden original de un reingreso (HU-30, criterio 1): órdenes
 * ENTREGADO de cualquier sucursal, por número o por DNI o RUC del cliente.
 * De otras sucursales solo se muestra el resumen (número, sucursal, equipo y
 * fecha) y lo necesario para registrar el reingreso. Solo administradores.
 */
export async function searchReentryCandidates(
  user: SessionUser,
  search: ReentrySearch,
): Promise<ActionResult<ReentryCandidate[]>> {
  const denied = checkCreateOrder(user);
  if (denied) return fail(denied);

  const [orders, tariffs] = await Promise.all([
    orderRepository.findReentryCandidates(
      search.kind === "number"
        ? { number: search.number }
        : { documentNumber: search.documentNumber },
      FINAL_STATUS_LIST,
      REENTRY_SEARCH_LIMIT,
    ),
    getGlobalTariffs(),
  ]);
  if (orders.length === 0) return fail(REENTRY_NOT_FOUND);

  const today = todayInLima();
  return ok(
    orders.map((order) => {
      const eligibility = reentryEligibility(
        order,
        tariffs.serviceWarrantyDays,
        today,
      );
      const selectable =
        eligibility.kind === "WITHIN" || eligibility.kind === "EXPIRED";
      return {
        id: order.id,
        number: order.number,
        branchName: order.branch.name,
        equipment: describeEquipment(order),
        customerName: order.customer.name,
        deliveredOn: formatPlainDate(
          toLimaPlainDate(order.deliveredAt ?? new Date()),
        ),
        eligibility,
        source: selectable
          ? {
              customer: {
                documentType: order.customer.documentType,
                documentNumber: order.customer.documentNumber,
                name: order.customer.name,
                whatsapp: order.customer.whatsapp,
              },
              serialNumber: order.serialNumber,
              reportedFault: order.reportedFault,
            }
          : null,
      };
    }),
  );
}

/**
 * Registra el reingreso de una orden entregada (HU-30). El cliente y el
 * equipo se copian de la original en el servidor; el administrador registra
 * la falla, los accesorios, el estado físico y las fotos. Dentro del plazo de
 * garantía de servicio queda en REINGRESO_GARANTIA_SERV, con prioridad y
 * vinculada a la original (criterio 2); pasado el plazo, es una orden de
 * servicio normal en INGRESADO, sin vínculo (criterio 3). La nueva orden queda
 * en la sucursal de quien la registra, aunque la original sea de otra.
 */
export async function createReentryOrder(
  user: SessionUser,
  originalOrderId: string,
  input: OrderReentryInput,
  photos: readonly Uint8Array[],
  /** Borrador que se está continuando (se elimina con la orden). */
  draftId?: string,
): Promise<
  ActionResult<{ id: string; number: string; withinWarranty: boolean }>
> {
  const denied = checkCreateOrder(user);
  if (denied) return fail(denied);

  const original = await orderRepository.findReentrySource(
    originalOrderId,
    FINAL_STATUS_LIST,
  );
  if (!original) return fail(ORDER_NOT_FOUND);
  if (original.status !== "ENTREGADO") return fail(REENTRY_NOT_DELIVERED);

  const intake = await checkIntakeBranch(user, input.branchId);
  if (!intake.ok) return intake;

  const photoError = checkIntakePhotos(photos);
  if (photoError) return photoError;

  const receivedAt = new Date();
  const tariffs = await getGlobalTariffs();
  const eligibility = reentryEligibility(
    original,
    tariffs.serviceWarrantyDays,
    toLimaPlainDate(receivedAt),
  );
  if (eligibility.kind === "NOT_REPAIRED") return fail(REENTRY_NOT_REPAIRED);
  if (eligibility.kind === "IN_PROGRESS") {
    return fail(reentryInProgress(eligibility.reentryNumber));
  }
  const within = eligibility.kind === "WITHIN";
  const deliveredOn = formatPlainDate(
    toLimaPlainDate(original.deliveredAt ?? receivedAt),
  );

  const photoPublicIds: string[] = [];
  try {
    for (const bytes of photos) {
      photoPublicIds.push(await uploadImage(bytes, EVIDENCE_FOLDER));
    }
    const result = await orderRepository.createReentryOrder(
      {
        branchId: intake.data,
        createdById: user.id,
        type: "SERVICE",
        status: within ? "REINGRESO_GARANTIA_SERV" : "INGRESADO",
        trackingToken: generateTrackingToken(),
        customer: original.customer,
        equipmentTypeId: original.equipmentTypeId,
        brand: original.brand,
        model: original.model,
        serialNumber: original.serialNumber,
        reportedFault: input.reportedFault,
        accessories: input.accessories,
        accessoriesOther: input.accessoriesOther,
        physicalConditions: input.physicalConditions,
        physicalNotes: input.physicalNotes,
        photoPublicIds,
        receivedAt,
        warranty: null,
        statusChange: null,
        draftId: await usableDraftId(user, draftId, "REENTRY"),
      },
      {
        originalOrderId: within ? original.id : null,
        note: within
          ? `Reingreso por garantía de servicio de ${original.number} (entregada el ${deliveredOn}, hace ${eligibility.daysSinceDelivery} días).`
          : `${REENTRY_OUT_OF_WARRANTY} de ${original.number} (entregada el ${deliveredOn}; venció el ${eligibility.expiredOn}): se registra como orden normal.`,
      },
      FINAL_STATUS_LIST,
    );
    if (!result.ok) {
      await deleteUploaded(photoPublicIds, user.id);
      return fail(
        result.reason === "in_progress"
          ? reentryInProgress(result.number)
          : REENTRY_NOT_DELIVERED,
      );
    }
    return ok({ id: result.id, number: result.number, withinWarranty: within });
  } catch (error) {
    await deleteUploaded(photoPublicIds, user.id);
    throw error;
  }
}

function reentryInProgress(number: string): string {
  return `Esta orden ya tiene un reingreso en curso: ${number}.`;
}

async function deleteUploaded(publicIds: string[], userId: string) {
  for (const publicId of publicIds) {
    try {
      await deleteImage(publicId);
    } catch (error) {
      console.error(
        `[orders] no se pudo borrar una foto huérfana (usuario ${userId}):`,
        error instanceof Error ? error.name : "desconocido",
      );
    }
  }
}

// ── Listado (HU-08) ────────────────────────────────────────────

export type OrderListItem = {
  id: string;
  number: string;
  receivedAt: Date;
  branchName: string;
  customerName: string;
  equipmentTypeName: string;
  type: OrderType;
  status: OrderStatus;
  technicianName: string | null;
  reportedFault: string;
  /** Reingreso por garantía de servicio aún activo (HU-12, criterio 3). */
  isPriority: boolean;
  /** En ENVIADO_A_STA: "Por enviar" o "En la marca" (HU-18); si no, null. */
  staShipment: StaShipmentState | null;
};

/**
 * Una página de órdenes según el rol. null si el usuario no puede ver órdenes.
 * El técnico ve solo las suyas, con las de prioridad primero (HU-12).
 */
export async function listOrders(
  user: SessionUser,
  filters: OrderFilters,
  page: number,
): Promise<Paginated<OrderListItem> | null> {
  const scope = orderScopeFor(user);
  if (!scope) return null;
  // El filtro de sucursal solo aplica a quien ve todas las sucursales.
  const effective: OrderFilters = scope.branchId
    ? { ...filters, branchId: undefined }
    : filters;

  const pagination = paginate({
    total: await orderRepository.countOrders(scope, effective),
    page,
    pageSize: PAGE_SIZE,
  });
  const orders = await orderRepository.listOrders(
    scope,
    effective,
    { skip: pagination.skip, take: pagination.pageSize },
    { priorityFirst: scope.technicianId !== undefined },
  );
  return {
    pagination,
    items: orders.map((order) => ({
      id: order.id,
      number: order.number,
      receivedAt: order.receivedAt,
      branchName: order.branch.name,
      customerName: order.customer.name,
      equipmentTypeName: order.equipmentType.name,
      type: order.type,
      status: order.status,
      technicianName: order.technician?.name ?? null,
      reportedFault: order.reportedFault,
      // Una orden entregada o cerrada ya no se marca como prioridad.
      isPriority: order.isPriority && isActiveStatus(order.status),
      staShipment: staShipmentState(order),
    })),
  };
}

// ── Detalle (HU-09) ────────────────────────────────────────────

export type OrderDetail = {
  id: string;
  number: string;
  type: OrderType;
  status: OrderStatus;
  receivedAt: Date;
  branch: {
    id: string;
    name: string;
    address: string;
    whatsapp: string;
    schedule: DaySchedule[];
  };
  /** Número de documento y contacto: solo para administradores (el técnico ve el nombre). */
  customer: {
    /** Nombre completo (DNI) o razón social (RUC). */
    name: string;
    documentType: CustomerDocumentType;
    documentNumber: string | null;
    whatsapp: string | null;
    email: string | null;
  };
  equipment: {
    typeName: string;
    brand: string | null;
    model: string | null;
    serialNumber: string | null;
  };
  reportedFault: string;
  accessories: Accessory[];
  accessoriesOther: string | null;
  physicalConditions: PhysicalCondition[];
  physicalNotes: string | null;
  /** Para precargar el formulario de corrección. */
  equipmentTypeId: string;
  /** Fecha de entrega al cliente (HU-15, criterio 2); null si no se entregó. */
  deliveredAt: Date | null;
  /**
   * Deshacer el último cambio de estado (solo ADMIN_GENERAL): estado al que
   * vuelve y qué datos se limpian. null si no se puede.
   */
  revert: { to: OrderStatus; effect: string | null } | null;
  /** Datos de compra y vigencia (HU-16); null si no es garantía o faltan datos. */
  warranty: {
    purchaseReceipt: string;
    purchaseDate: string;
    warrantyMonths: number;
    /** Último día de garantía (dd/mm/aaaa), calculado desde la compra. */
    expiresOn: string;
    isValid: boolean;
    exception: boolean;
  } | null;
  /**
   * Envío a la marca (HU-18): en ENVIADO_A_STA o si ya se registró. Sin fecha
   * = "Por enviar". `sentAt` (AAAA-MM-DD) precarga el formulario.
   */
  staShipment: {
    state: StaShipmentState | null;
    staName: string | null;
    sentAt: string | null;
    sentOn: string | null;
    /** Respuesta de la marca y fecha de retorno (HU-19); null si no hay. */
    resolution: string | null;
    returnedOn: string | null;
    /** Cotización externa de la marca (HU-28); null si no hay. */
    quote: {
      amountCents: number;
      response: QuoteResponse;
      respondedAt: Date | null;
    } | null;
    /**
     * Gestión que cobra el STA, registrada con "Falla de usuario" o
     * "Cotización externa"; null con otra respuesta o sin respuesta.
     */
    managementFeeCents: number | null;
    /**
     * Gestión con la que se precarga "Registrar respuesta de la marca": la de
     * la orden o, si no tiene, la global. null si no se puede registrar.
     */
    suggestedManagementFeeCents: number | null;
    /** Nota de crédito de la marca (HU-29); null si no hay. */
    creditNote: {
      type: string;
      product: string | null;
      amountCents: number | null;
    } | null;
  } | null;
  /** Causa de la falla que clasificó el técnico (HU-17); null si no hay. */
  warrantyCause: { label: string; reason: string | null } | null;
  /** Reingreso por garantía de servicio aún activo (HU-30, criterio 2). */
  isPriority: boolean;
  /**
   * Cobro registrado al entregar (HU-33, criterio 4), solo para la vista de
   * administración; null si aún no se entrega. `method` null = sin cobro.
   */
  payment: {
    amountCents: number;
    method: string | null;
    paidAt: Date;
    branchName: string;
    takenByName: string;
  } | null;
  /**
   * Orden original de este reingreso (HU-30). `canOpen`: el usuario puede ver
   * su detalle (un ADMIN_SUCURSAL solo ve el número si es de otra sucursal).
   */
  reentryOf: LinkedOrder | null;
  /** Reingresos registrados desde esta orden. */
  reentries: LinkedOrder[];
  /**
   * Opciones para clasificar la causa desde el detalle (HU-17): solo el
   * técnico asignado y en EVALUACION_GARANTIA. Vacío si no puede.
   */
  classifyMoves: BoardMove[];
  technician: { id: string; name: string } | null;
  createdByName: string;
  /** URLs firmadas generadas en cada render; nunca se guardan. */
  photos: { id: string; thumbUrl: string; fullUrl: string }[];
  /** Fotos registradas que no se pueden mostrar (Cloudinary sin configurar). */
  hiddenPhotoCount: number;
  /** Ruta pública de seguimiento; null para el técnico. */
  trackingPath: string | null;
  /** Historial: notas, cambios de estado y demás acciones (HU-13). */
  events: {
    id: string;
    type: OrderEventType;
    detail: string | null;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus | null;
    createdAt: Date;
    actorName: string;
  }[];
  permissions: {
    /** Asignar o cambiar técnico (DEMO lo ve deshabilitado). */
    showAssign: boolean;
    canAssign: boolean;
    /** Escribir notas del trabajo: el técnico asignado, mientras la orden esté activa. */
    canAddNote: boolean;
    /** Registrar la entrega (HU-15, criterio 1); DEMO lo ve deshabilitado. */
    showDeliver: boolean;
    canDeliver: boolean;
    /** Corregir equipo y falla: administradores, orden activa; DEMO deshabilitado. */
    showEdit: boolean;
    canEdit: boolean;
    /** Registrar datos de compra: garantía en INGRESADO_GARANTIA (HU-16). */
    showWarrantyPurchase: boolean;
    canWarrantyPurchase: boolean;
    /** Deshacer el último cambio de estado: ADMIN_GENERAL; DEMO deshabilitado. */
    showRevert: boolean;
    canRevert: boolean;
    /** Registrar o corregir el envío a la marca (HU-18): en ENVIADO_A_STA. */
    showStaShipment: boolean;
    canStaShipment: boolean;
    /** Registrar la respuesta de la marca (HU-19): ya enviada a la marca. */
    showStaReturn: boolean;
    canStaReturn: boolean;
    /** Avisar por WhatsApp de la cotización de la marca pendiente (HU-28). */
    showStaQuoteNotice: boolean;
    canStaQuoteNotice: boolean;
    /** Transferir a otra sucursal (HU-24): orden no entregada ni cerrada. */
    showTransfer: boolean;
    canTransfer: boolean;
  };
};

export type LinkedOrder = { id: string; number: string; canOpen: boolean };

export type OrderDetailResult =
  | { status: "ok"; order: OrderDetail }
  | { status: "not_found" }
  | { status: "forbidden" };

export async function getOrderDetail(
  user: SessionUser,
  id: string,
): Promise<OrderDetailResult> {
  const order = await orderRepository.findOrderDetail(id);
  if (!order) return { status: "not_found" };
  if (!canViewOrder(user, order)) return { status: "forbidden" };

  const isAdminView = user.role !== "TECNICO";
  // El historial llega del más reciente al más antiguo.
  const revertTo = isActiveStatus(order.status)
    ? previousStatus([...order.events].reverse(), order.status)
    : null;
  const revertVisible =
    revertTo !== null &&
    (user.role === "ADMIN_GENERAL" || user.role === "DEMO");
  const canMutate = checkOrderAdminMutation(user, order.branchId) === null;
  const activeOrder = isActiveStatus(order.status);
  const media = isMediaConfigured();
  const staReturnVisible =
    staShipmentState(order) === "SENT" && (canMutate || user.role === "DEMO");
  const orderManagementCents =
    order.managementFeeOverride !== null
      ? decimalToCents(order.managementFeeOverride)
      : null;
  const suggestedManagementFeeCents = staReturnVisible
    ? (orderManagementCents ?? (await getGlobalTariffs()).managementFeeCents)
    : null;

  return {
    status: "ok",
    order: {
      id: order.id,
      number: order.number,
      type: order.type,
      status: order.status,
      receivedAt: order.receivedAt,
      branch: {
        id: order.branchId,
        name: order.branch.name,
        address: order.branch.address,
        whatsapp: order.branch.whatsapp,
        schedule: parseStoredSchedule(order.branch.openingSchedule),
      },
      customer: {
        name: order.customer.name,
        documentType: order.customer.documentType,
        documentNumber: isAdminView ? order.customer.documentNumber : null,
        whatsapp: isAdminView ? order.customer.whatsapp : null,
        email: isAdminView ? order.customer.email : null,
      },
      equipment: {
        typeName: order.equipmentType.name,
        brand: order.brand,
        model: order.model,
        serialNumber: order.serialNumber,
      },
      reportedFault: order.reportedFault,
      accessories: order.accessories,
      accessoriesOther: order.accessoriesOther,
      physicalConditions: order.physicalConditions,
      physicalNotes: order.physicalNotes,
      equipmentTypeId: order.equipmentTypeId,
      deliveredAt: order.deliveredAt,
      revert:
        revertVisible && revertTo
          ? { to: revertTo, effect: revertEffect(order.status, revertTo) }
          : null,
      warranty: warrantySummary(order),
      staShipment:
        order.status === "ENVIADO_A_STA" || order.staSentAt
          ? {
              state: staShipmentState(order),
              staName: order.staName,
              sentAt: order.staSentAt
                ? dbDateToPlainDate(order.staSentAt)
                : null,
              sentOn: order.staSentAt
                ? formatPlainDate(dbDateToPlainDate(order.staSentAt))
                : null,
              resolution: order.staResolution
                ? STA_RESOLUTION_LABELS[order.staResolution]
                : null,
              returnedOn: order.staReturnedAt
                ? formatPlainDate(dbDateToPlainDate(order.staReturnedAt))
                : null,
              quote:
                order.staQuoteAmount && order.staQuoteResponse
                  ? {
                      amountCents: decimalToCents(order.staQuoteAmount),
                      response: order.staQuoteResponse,
                      respondedAt: order.staQuoteRespondedAt,
                    }
                  : null,
              managementFeeCents:
                order.staResolution === "USER_FAULT" ||
                order.staResolution === "EXTERNAL_QUOTE"
                  ? orderManagementCents
                  : null,
              suggestedManagementFeeCents,
              creditNote: order.creditNoteType
                ? {
                    type: CREDIT_NOTE_TYPE_LABELS[order.creditNoteType],
                    product: order.creditNoteProduct,
                    amountCents: order.creditNoteAmount
                      ? decimalToCents(order.creditNoteAmount)
                      : null,
                  }
                : null,
            }
          : null,
      isPriority: order.isPriority && activeOrder,
      payment:
        isAdminView &&
        order.paidAmount !== null &&
        order.paidAt &&
        order.paidBranch &&
        order.paymentTakenBy
          ? {
              amountCents: decimalToCents(order.paidAmount),
              method: order.paymentMethod
                ? PAYMENT_METHOD_LABELS[order.paymentMethod]
                : null,
              paidAt: order.paidAt,
              branchName: order.paidBranch.name,
              takenByName: order.paymentTakenBy.name,
            }
          : null,
      reentryOf: order.originalOrder
        ? linkedOrder(user, order.originalOrder)
        : null,
      reentries: order.reentries.map((reentry) => linkedOrder(user, reentry)),
      warrantyCause: order.warrantyCause
        ? {
            label: WARRANTY_CAUSE_LABELS[order.warrantyCause],
            reason: order.warrantyCauseReason,
          }
        : null,
      classifyMoves:
        user.role === "TECNICO" && order.technicianId === user.id
          ? getAvailableActions(order.status, "TECNICO")
              .filter((t) => WARRANTY_CAUSE_BY_ACTION[t.action])
              .map(toBoardMove)
          : [],
      technician: order.technician,
      createdByName: order.createdBy.name,
      photos: media
        ? order.photos.map((photo) => ({
            id: photo.id,
            thumbUrl: evidenceUrl(photo.publicId, "thumb"),
            fullUrl: evidenceUrl(photo.publicId, "full"),
          }))
        : [],
      hiddenPhotoCount: media ? 0 : order.photos.length,
      trackingPath: isAdminView ? trackingPath(order.trackingToken) : null,
      events: order.events.map((event) => ({
        id: event.id,
        type: event.type,
        detail: event.detail,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        createdAt: event.createdAt,
        actorName: event.actor?.name ?? "Cliente",
      })),
      permissions: {
        showAssign: activeOrder && (canMutate || user.role === "DEMO"),
        canAssign: activeOrder && canMutate,
        canAddNote: checkAddNote(user, order) === null,
        showDeliver:
          isReadyForDelivery(order.status) &&
          (canMutate || user.role === "DEMO"),
        canDeliver: isReadyForDelivery(order.status) && canMutate,
        showEdit: activeOrder && (canMutate || user.role === "DEMO"),
        canEdit: activeOrder && canMutate,
        showWarrantyPurchase:
          needsWarrantyPurchase(order) && (canMutate || user.role === "DEMO"),
        canWarrantyPurchase: needsWarrantyPurchase(order) && canMutate,
        showRevert: revertVisible,
        canRevert: revertVisible && user.role === "ADMIN_GENERAL",
        showStaShipment:
          order.status === "ENVIADO_A_STA" &&
          (canMutate || user.role === "DEMO"),
        canStaShipment: order.status === "ENVIADO_A_STA" && canMutate,
        showStaReturn: staReturnVisible,
        canStaReturn: staShipmentState(order) === "SENT" && canMutate,
        showStaQuoteNotice:
          awaitsStaQuoteResponse(order) && (canMutate || user.role === "DEMO"),
        canStaQuoteNotice: awaitsStaQuoteResponse(order) && canMutate,
        // HU-24: no en órdenes entregadas ni cerradas con nota de crédito.
        showTransfer: activeOrder && (canMutate || user.role === "DEMO"),
        canTransfer: activeOrder && canMutate,
      },
    },
  };
}

/** Otra orden enlazada desde el detalle, con permiso para abrirla o no. */
function linkedOrder(
  user: SessionUser,
  order: { id: string; number: string; branchId: string },
): LinkedOrder {
  const canOpen =
    user.role === "ADMIN_GENERAL" ||
    user.role === "DEMO" ||
    (user.role === "ADMIN_SUCURSAL" && user.branchId === order.branchId);
  return { id: order.id, number: order.number, canOpen };
}

// ── Asignación de técnico (HU-10) ──────────────────────────────

export type TechnicianOption = {
  id: string;
  name: string;
  /** Órdenes activas del técnico (HU-11, criterio 3). */
  activeOrders: number;
};

/** Técnicos activos de la sucursal donde está la orden, con su carga (HU-10 y HU-11). */
export async function listAssignableTechnicians(
  user: SessionUser,
  orderId: string,
): Promise<TechnicianOption[] | null> {
  const order = await orderRepository.findOrderForUpdate(orderId);
  if (!order || !canViewOrder(user, order) || user.role === "TECNICO") {
    return null;
  }
  return staffRepository.listActiveTechnicians(
    order.branchId,
    FINAL_STATUS_LIST,
  );
}

export async function assignTechnician(
  user: SessionUser,
  orderId: string,
  technicianId: string,
): Promise<ActionResult<{ technicianName: string; status: OrderStatus }>> {
  const order = await orderRepository.findOrderForUpdate(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);

  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);

  // HU-10, criterio 4: no en órdenes entregadas o cerradas.
  if (!isActiveStatus(order.status)) {
    return fail("No se puede cambiar el técnico de una orden finalizada.");
  }
  if (order.technicianId === technicianId) {
    const message = "Ese técnico ya está asignado a la orden.";
    return fail(message, { technicianId: message });
  }

  const technician = await staffRepository.findStaffMember(technicianId);
  if (
    !technician ||
    technician.role !== "TECNICO" ||
    !technician.isActive ||
    technician.branchId !== order.branchId
  ) {
    const message = "Elige un técnico activo de la sucursal de la orden.";
    return fail(message, { technicianId: message });
  }

  // HU-10, criterios 2 y 3: de INGRESADO pasa a EN_DIAGNOSTICO (según el
  // cuadro de estados); en cualquier otro estado, el estado no cambia.
  let toStatus = order.status;
  if (order.status === "INGRESADO") {
    const transition = resolveTransition(
      order.status,
      "ASSIGN_TECHNICIAN",
      "ADMIN",
    );
    if (!transition.ok) return fail(FORBIDDEN);
    toStatus = transition.to;
  }

  const detail = order.technician
    ? `Técnico cambiado de ${order.technician.name} a ${technician.name}.`
    : `Técnico asignado: ${technician.name}.`;

  const saved = await orderRepository.assignTechnician({
    orderId,
    actorId: user.id,
    expected: { status: order.status, technicianId: order.technicianId },
    technicianId,
    toStatus,
    detail,
    // El historial muestra el estado anterior y el nuevo (HU-13, criterio 3).
    statusDetail: "Cambio automático al asignar el técnico.",
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok({ technicianName: technician.name, status: toStatus });
}

// ── Notas del trabajo (HU-13) ──────────────────────────────────

export const NOTE_ON_FINISHED_ORDER =
  "No se pueden agregar notas a una orden entregada o cerrada.";

/**
 * Solo el técnico asignado escribe notas, y solo mientras la orden esté activa.
 * null si puede; si no, el mensaje de error.
 */
function checkAddNote(
  user: SessionUser,
  order: { technicianId: string | null; status: OrderStatus },
): string | null {
  if (user.role === "DEMO") return DEMO_READ_ONLY;
  if (user.role !== "TECNICO" || order.technicianId !== user.id) {
    return FORBIDDEN;
  }
  if (!isActiveStatus(order.status)) return NOTE_ON_FINISHED_ORDER;
  return null;
}

/** Guarda una nota del trabajo realizado en el historial de la orden (HU-13). */
export async function addOrderNote(
  user: SessionUser,
  orderId: string,
  note: string,
): Promise<ActionResult<null>> {
  const order = await orderRepository.findOrderForUpdate(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkAddNote(user, order);
  if (denied) return fail(denied);

  await orderRepository.addOrderNote({ orderId, actorId: user.id, note });
  return ok(null);
}

// ── Tablero del técnico y cambio de estado (HU-14) ─────────────

export const STATUS_CHANGE_ON_FINISHED_ORDER =
  "No se puede cambiar el estado de una orden entregada o cerrada.";
export const INVALID_TRANSITION =
  "Ese cambio de estado no está permitido para esta orden.";

/**
 * Acciones del cuadro con su propio flujo, que piden datos o comprobaciones
 * adicionales: el cambio de estado genérico las rechaza para que nadie se
 * salte esos datos enviando la acción directamente.
 */
const DEDICATED_FLOW_ACTIONS: ReadonlySet<TransitionAction> = new Set([
  "ASSIGN_TECHNICIAN", // técnico de la misma sucursal (HU-10)
  "DELIVER", // verificación de accesorios (HU-15)
  "FINISH_WORK", // liquidación de lo ejecutado (HU-31)
  "WARRANTY_VALID", // datos de compra y vigencia (HU-16)
  "WARRANTY_EXPIRED",
  "STA_WARRANTY_APPROVED", // respuesta de la marca y fecha de retorno (HU-19)
  "STA_USER_FAULT",
  "STA_EXTERNAL_QUOTE", // monto de la cotización externa (HU-28)
  "STA_CREDIT_NOTE", // datos de la nota de crédito (HU-29)
  "APPROVE_QUOTE", // el cliente desde la vista pública (HU-27)
  "REJECT_QUOTE",
]);

/** Causa de la falla que guarda cada clasificación de garantía (HU-17). */
const WARRANTY_CAUSE_BY_ACTION: Partial<
  Record<TransitionAction, WarrantyCause>
> = {
  CLASSIFY_MISUSE: "MISUSE",
  CLASSIFY_SOFTWARE: "SOFTWARE",
  CLASSIFY_FACTORY_DEFECT: "FACTORY_DEFECT",
};

export type BoardTabKey = "service" | "warranty";

/**
 * Pestañas del tablero: los estados activos de cada camino del cuadro, en su
 * orden. Cada tarjeta va en la pestaña de su estado (una garantía vencida o
 * derivada a servicio sigue en "Servicio técnico"); el reingreso por garantía
 * de servicio es parte del camino de servicio técnico.
 */
export const BOARD_TABS: readonly {
  key: BoardTabKey;
  label: string;
  statuses: readonly OrderStatus[];
}[] = [
  {
    key: "service",
    label: "Servicio técnico",
    statuses: [
      "REINGRESO_GARANTIA_SERV",
      "EN_DIAGNOSTICO",
      "EN_REPARACION",
      "ESPERANDO_APROBACION",
      "LISTO_PARA_ENTREGA",
    ],
  },
  {
    key: "warranty",
    label: "Garantías (RMA)",
    statuses: [
      "INGRESADO_GARANTIA",
      "EVALUACION_GARANTIA",
      "DERIVADO_A_SERVICIO",
      "ENVIADO_A_STA",
      "ESPERANDO_APROB_STA",
      "LISTO_ENTREGA_GARANTIA",
    ],
  },
];

/** Una opción de "Mover a…": solo las que el cuadro permite al técnico. */
export type BoardMove = {
  action: TransitionAction;
  to: OrderStatus;
  label: string;
  /** Texto obligatorio (etiqueta y mensaje de error), o null. */
  detail: { label: string; error: string } | null;
};

export type BoardCard = {
  id: string;
  number: string;
  type: OrderType;
  status: OrderStatus;
  isPriority: boolean;
  equipmentTypeName: string;
  reportedFault: string;
  moves: BoardMove[];
};

/** Opción de cambio de estado lista para el navegador (sin los responsables). */
function toBoardMove(t: Transition): BoardMove {
  return {
    action: t.action,
    to: t.to,
    label: t.label,
    detail: t.detail ? { label: t.detail.label, error: t.detail.error } : null,
  };
}

export type BoardColumn = { status: OrderStatus; locked: boolean };

export type TechnicianBoard = {
  tabs: { key: BoardTabKey; label: string; columns: BoardColumn[] }[];
  cards: BoardCard[];
};

/**
 * Tablero "Mis órdenes" del técnico (HU-14): sus órdenes activas por estado,
 * con prioridad primero, y las acciones válidas de cada tarjeta según el
 * cuadro. Las columnas a las que el técnico no puede llevar órdenes van con
 * candado. null si el usuario no es técnico.
 */
export async function getTechnicianBoard(
  user: SessionUser,
): Promise<TechnicianBoard | null> {
  if (user.role !== "TECNICO") return null;
  const orders = await orderRepository.listBoardOrders(
    user.id,
    FINAL_STATUS_LIST,
  );
  const cards: BoardCard[] = orders.map((order) => ({
    id: order.id,
    number: order.number,
    type: order.type,
    status: order.status,
    isPriority: order.isPriority,
    equipmentTypeName: order.equipmentType.name,
    reportedFault: order.reportedFault,
    moves: getAvailableActions(order.status, "TECNICO").map(toBoardMove),
  }));

  const targets = targetStatusesFor("TECNICO");
  const known = new Set(BOARD_TABS.flatMap((tab) => tab.statuses));
  // Un estado activo fuera de las pestañas (no debería pasar) va en la primera.
  const extra = [
    ...new Set(
      cards.map((card) => card.status).filter((status) => !known.has(status)),
    ),
  ];
  return {
    tabs: BOARD_TABS.map((tab, index) => ({
      key: tab.key,
      label: tab.label,
      columns: [...(index === 0 ? extra : []), ...tab.statuses].map(
        (status) => ({ status, locked: !targets.has(status) }),
      ),
    })),
    cards,
  };
}

/**
 * Cambia el estado de la orden según el cuadro (HU-14 y parte de la HU-17).
 * - El técnico solo en sus órdenes asignadas; el administrador según su
 *   sucursal. DEMO nunca.
 * - La acción debe estar en el cuadro para el estado actual y ese responsable.
 * - Si la acción exige texto, sin texto no se permite el cambio.
 * - Si la orden cambió desde que la persona la vio, se rechaza.
 * El cambio y su historial se guardan en la misma transacción.
 */
export async function changeOrderStatus(
  user: SessionUser,
  orderId: string,
  input: OrderStatusChangeInput,
): Promise<ActionResult<{ status: OrderStatus }>> {
  if (user.role === "DEMO") return fail(DEMO_READ_ONLY);

  const order = await orderRepository.findOrderForUpdate(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);

  const actor = actorForRole(user.role);
  if (!actor) return fail(FORBIDDEN);
  if (actor === "TECNICO") {
    if (order.technicianId !== user.id) return fail(FORBIDDEN);
  } else {
    const denied = checkOrderAdminMutation(user, order.branchId);
    if (denied) return fail(denied);
  }

  if (!isActiveStatus(order.status)) {
    return fail(STATUS_CHANGE_ON_FINISHED_ORDER);
  }
  // Otra persona movió la orden mientras tanto.
  if (order.status !== input.expectedStatus) return fail(ORDER_CHANGED);

  const action = parseTransitionAction(input.action);
  if (!action || DEDICATED_FLOW_ACTIONS.has(action)) {
    return fail(INVALID_TRANSITION);
  }
  const transition = resolveTransition(order.status, action, actor);
  if (!transition.ok) {
    return fail(
      transition.reason === "FORBIDDEN_ACTOR" ? FORBIDDEN : INVALID_TRANSITION,
    );
  }
  const definition = getAvailableActions(order.status, actor).find(
    (t) => t.action === action,
  );
  if (!definition) return fail(INVALID_TRANSITION);

  // HU-14, criterio 3, y HU-17, criterio 4: el texto es obligatorio.
  const text = input.detail?.trim() || null;
  if (definition.detail && !text) {
    return fail(definition.detail.error, { detail: definition.detail.error });
  }

  const cause = WARRANTY_CAUSE_BY_ACTION[action];
  const saved = await orderRepository.changeOrderStatus({
    orderId,
    actorId: user.id,
    expected: { status: order.status, technicianId: order.technicianId },
    toStatus: transition.to,
    // En el historial: la opción elegida y, si hay, el texto escrito.
    detail: text ? `${definition.label}: ${text}` : `${definition.label}.`,
    // HU-17: la causa y su motivo (obligatorio) se muestran en el detalle.
    warrantyCause: cause && text ? { cause, reason: text } : undefined,
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok({ status: transition.to });
}

// ── Entrega (HU-15) ────────────────────────────────────────────

export const NOT_READY_FOR_DELIVERY =
  "Solo se puede registrar la entrega de una orden lista para entrega.";

/** Estados desde los que el cuadro permite entregar (LISTO_PARA_ENTREGA o LISTO_ENTREGA_GARANTIA). */
function isReadyForDelivery(status: OrderStatus): boolean {
  return resolveTransition(status, "DELIVER", "ADMIN").ok;
}

export const SETTLEMENT_MISSING =
  "No se puede cobrar: la orden se terminó sin registrar lo ejecutado. Pide al administrador general que deshaga el último cambio para que el técnico lo registre.";
export const CHARGES_CHANGED =
  "El total a cobrar cambió mientras registrabas la entrega. Cierra el formulario y revísalo de nuevo.";

/**
 * Registra que el cliente recogió su equipo (HU-15) y su pago (HU-33): el
 * administrador de la sucursal donde está la orden o el ADMIN_GENERAL; DEMO
 * nunca. Se cobra el total de la liquidación, calculado aquí (HU-32); si es
 * mayor a S/ 0 se exige el método de pago y, si es S/ 0, no se pide. La orden
 * pasa a ENTREGADO, deja de tener prioridad y ya no admite cambios de estado.
 * El cobro queda con el monto, el método, la fecha, la sucursal y quién cobró.
 */
export async function deliverOrder(
  user: SessionUser,
  orderId: string,
  input: Pick<
    OrderDeliveryInput,
    "expectedStatus" | "expectedTotalCents" | "paymentMethod"
  >,
): Promise<ActionResult<{ deliveredAt: Date }>> {
  const { expectedStatus } = input;
  const order = await orderRepository.findOrderForUpdate(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);

  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);

  // Otra persona cambió la orden mientras tanto.
  if (order.status !== expectedStatus) return fail(ORDER_CHANGED);
  const transition = resolveTransition(order.status, "DELIVER", "ADMIN");
  if (!transition.ok) return fail(NOT_READY_FOR_DELIVERY);

  const charges = await getChargesForDelivery(orderId);
  if (charges?.status !== "ready") return fail(SETTLEMENT_MISSING);
  const total = charges.totalCents;
  if (total !== input.expectedTotalCents) return fail(CHARGES_CHANGED);
  // Criterio 2: con monto, el pago es obligatorio; criterio 3: con S/ 0, no se pide.
  const method = total > 0 ? input.paymentMethod : null;
  if (total > 0 && !method) {
    return fail(PAYMENT_METHOD_REQUIRED, {
      paymentMethod: PAYMENT_METHOD_REQUIRED,
    });
  }

  const deliveredAt = new Date();
  const saved = await orderRepository.deliverOrder({
    orderId,
    actorId: user.id,
    expectedStatus: order.status,
    toStatus: transition.to,
    deliveredAt,
    payment: {
      amount: centsToDecimalString(total),
      method,
      branchId: order.branchId,
    },
    deliveryDetail:
      total > 0
        ? "Equipo entregado al cliente."
        : "Equipo entregado al cliente. Sin cobro (S/ 0.00).",
    paymentDetail: method
      ? `Cobro de ${formatPEN(total)} en ${PAYMENT_METHOD_LABELS[method].toLowerCase()} (${charges.caseLabel.toLowerCase()}).`
      : null,
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok({ deliveredAt });
}

// ── Corrección de datos de la orden ────────────────────────────

export const EDIT_ON_FINISHED_ORDER =
  "No se pueden corregir los datos de una orden entregada o cerrada.";
export const NOTHING_TO_UPDATE = "No cambiaste ningún dato.";

/**
 * Tipos de equipo para corregir la orden: los activos y, si el actual está
 * desactivado, también ese (para no obligar a cambiarlo). null si no puede.
 */
export async function getOrderEditOptions(
  user: SessionUser,
  orderId: string,
): Promise<{ id: string; name: string }[] | null> {
  const order = await orderRepository.findOrderForEdit(orderId);
  if (!order || !canViewOrder(user, order) || user.role === "TECNICO") {
    return null;
  }
  const types = await equipmentTypeRepository.listActiveEquipmentTypes();
  return types.some((type) => type.id === order.equipmentTypeId)
    ? types
    : [{ id: order.equipmentTypeId, name: order.equipmentType.name }, ...types];
}

const EDIT_FIELD_LABELS = {
  equipmentTypeId: "Tipo de equipo",
  brand: "Marca",
  model: "Modelo",
  serialNumber: "N.° de serie",
  reportedFault: "Falla reportada",
} as const;

function shown(value: string | null): string {
  return value ? `«${value}»` : "(vacío)";
}

/**
 * Corrige el tipo de equipo, la marca, el modelo, el N.° de serie y la falla
 * reportada de una orden activa: el administrador de su sucursal o el
 * ADMIN_GENERAL; DEMO nunca. El historial guarda el motivo y cada campo
 * cambiado con su valor anterior y el nuevo.
 */
export async function editOrderDetails(
  user: SessionUser,
  orderId: string,
  input: OrderEditInput,
): Promise<ActionResult<null>> {
  const order = await orderRepository.findOrderForEdit(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);

  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);
  if (!isActiveStatus(order.status)) return fail(EDIT_ON_FINISHED_ORDER);

  // Un tipo de equipo nuevo debe estar activo; el actual se puede conservar.
  let newTypeName = order.equipmentType.name;
  if (input.equipmentTypeId !== order.equipmentTypeId) {
    const type = await equipmentTypeRepository.findEquipmentType(
      input.equipmentTypeId,
    );
    if (!type?.isActive) {
      return fail(EQUIPMENT_TYPE_INVALID, {
        equipmentTypeId: EQUIPMENT_TYPE_INVALID,
      });
    }
    newTypeName = type.name;
  }

  const expected = {
    equipmentTypeId: order.equipmentTypeId,
    brand: order.brand,
    model: order.model,
    serialNumber: order.serialNumber,
    reportedFault: order.reportedFault,
  };
  const changes = {
    equipmentTypeId: input.equipmentTypeId,
    brand: input.brand,
    model: input.model,
    serialNumber: input.serialNumber,
    reportedFault: input.reportedFault,
  };
  const lines = (Object.keys(EDIT_FIELD_LABELS) as (keyof typeof changes)[])
    .filter((field) => expected[field] !== changes[field])
    .map((field) => {
      const before =
        field === "equipmentTypeId"
          ? order.equipmentType.name
          : expected[field];
      const after = field === "equipmentTypeId" ? newTypeName : changes[field];
      return `${EDIT_FIELD_LABELS[field]}: ${shown(before)} → ${shown(after)}`;
    });
  if (lines.length === 0) return fail(NOTHING_TO_UPDATE);

  const saved = await orderRepository.updateOrderDetails({
    orderId,
    actorId: user.id,
    finalStatuses: FINAL_STATUS_LIST,
    expected,
    changes,
    detail: [`Motivo: ${input.reason}`, ...lines].join("\n"),
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok(null);
}

// ── Garantía de producto: datos de compra y vigencia (HU-16) ───

export const INVALID_WARRANTY_DATA =
  "Completa los datos de compra de la garantía.";
export const PURCHASE_AFTER_INTAKE =
  "La fecha de compra no puede ser posterior a la fecha de ingreso.";
export const WARRANTY_ALREADY_REGISTERED =
  "Los datos de compra solo se registran en órdenes de garantía recién ingresadas.";

type WarrantyStep =
  | {
      ok: true;
      warranty: orderRepository.WarrantyPurchaseData;
      toStatus: OrderStatus;
      detail: string;
    }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Paso desde INGRESADO_GARANTIA según la vigencia (HU-16, criterios 2 a 5):
 * se calcula siempre desde la fecha de compra y con la fecha de ingreso en
 * Lima. La transición sale de la máquina de estados (responsable: ADMIN).
 */
function resolveWarrantyStep(
  from: OrderStatus,
  purchase: WarrantyPurchaseInput,
  receivedAt: Date,
): WarrantyStep {
  const intakeDate = toLimaPlainDate(receivedAt);
  if (purchase.purchaseDate > intakeDate) {
    return {
      ok: false,
      error: PURCHASE_AFTER_INTAKE,
      fieldErrors: { purchaseDate: PURCHASE_AFTER_INTAKE },
    };
  }
  const decision = decideWarrantyIntake({
    purchaseDate: purchase.purchaseDate,
    warrantyMonths: purchase.warrantyMonths,
    intakeDate,
    brandException: purchase.warrantyException,
  });
  const transition = resolveTransition(from, decision.action, "ADMIN");
  if (!transition.ok) return { ok: false, error: WARRANTY_ALREADY_REGISTERED };
  return {
    ok: true,
    warranty: {
      purchaseReceipt: purchase.purchaseReceipt,
      purchaseDate: plainDateToDbDate(purchase.purchaseDate),
      warrantyMonths: purchase.warrantyMonths,
      // La excepción solo tiene efecto (y se guarda) si la garantía venció.
      warrantyException: !decision.isValid && purchase.warrantyException,
    },
    toStatus: transition.to,
    detail: decision.detail,
  };
}

function needsWarrantyPurchase(order: {
  type: OrderType;
  status: OrderStatus;
}): boolean {
  return order.type === "WARRANTY" && order.status === "INGRESADO_GARANTIA";
}

function warrantySummary(order: {
  type: OrderType;
  receivedAt: Date;
  purchaseReceipt: string | null;
  purchaseDate: Date | null;
  warrantyMonths: number | null;
  warrantyException: boolean;
}): OrderDetail["warranty"] {
  if (
    order.type !== "WARRANTY" ||
    !order.purchaseReceipt ||
    !order.purchaseDate ||
    !order.warrantyMonths
  ) {
    return null;
  }
  const purchaseDate = dbDateToPlainDate(order.purchaseDate);
  const result = evaluateProductWarranty({
    purchaseDate,
    warrantyMonths: order.warrantyMonths,
    intakeDate: toLimaPlainDate(order.receivedAt),
    brandException: order.warrantyException,
  });
  return {
    purchaseReceipt: order.purchaseReceipt,
    purchaseDate: formatPlainDate(purchaseDate),
    warrantyMonths: order.warrantyMonths,
    expiresOn: formatPlainDate(result.expiresOn),
    isValid: result.isValid,
    exception: order.warrantyException,
  };
}

/**
 * Registra los datos de compra de una orden de garantía que ingresó sin ellos
 * y aplica el paso según la vigencia (HU-16): administrador de su sucursal o
 * ADMIN_GENERAL; DEMO nunca.
 */
export async function registerWarrantyPurchase(
  user: SessionUser,
  orderId: string,
  purchase: WarrantyPurchaseInput,
): Promise<ActionResult<{ status: OrderStatus }>> {
  const order = await orderRepository.findOrderForUpdate(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);
  if (!needsWarrantyPurchase(order)) return fail(WARRANTY_ALREADY_REGISTERED);

  const step = resolveWarrantyStep(order.status, purchase, order.receivedAt);
  if (!step.ok) return fail(step.error, step.fieldErrors);

  const saved = await orderRepository.registerWarrantyPurchase({
    orderId,
    actorId: user.id,
    warranty: step.warranty,
    fromStatus: order.status,
    toStatus: step.toStatus,
    detail: step.detail,
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok({ status: step.toStatus });
}

// ── Envío al servicio técnico autorizado de la marca (HU-18) ───

export const SHIPMENT_NOT_AT_STA =
  "Solo se registra el envío de una orden en “Enviado a la marca”.";
export const SHIPMENT_BEFORE_INTAKE =
  "La fecha de envío no puede ser anterior a la fecha de ingreso.";

/** "Por enviar" o "En la marca" mientras la orden está en ENVIADO_A_STA. */
function staShipmentState(order: {
  status: OrderStatus;
  staSentAt: Date | null;
}): StaShipmentState | null {
  if (order.status !== "ENVIADO_A_STA") return null;
  return order.staSentAt ? "SENT" : "PENDING";
}

/**
 * Registra o corrige el envío del equipo al STA de la marca (HU-18, decisión
 * A): el administrador de la sucursal de la orden o el ADMIN_GENERAL; DEMO
 * nunca. La orden ya está en ENVIADO_A_STA (la dejó ahí el técnico al
 * clasificar "Defecto de fábrica") y no cambia de estado: solo se guardan el
 * STA y la fecha, que distinguen "Por enviar" de "En la marca". Cada registro
 * o corrección queda en el historial como "Envío a la marca".
 */
export async function registerStaShipment(
  user: SessionUser,
  orderId: string,
  input: StaShipmentInput,
): Promise<ActionResult<null>> {
  const order = await orderRepository.findOrderForShipment(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);
  if (order.status !== "ENVIADO_A_STA") return fail(SHIPMENT_NOT_AT_STA);
  if (input.staSentAt < toLimaPlainDate(order.receivedAt)) {
    return fail(SHIPMENT_BEFORE_INTAKE, { staSentAt: SHIPMENT_BEFORE_INTAKE });
  }

  const previous = order.staSentAt
    ? { staName: order.staName, sentAt: dbDateToPlainDate(order.staSentAt) }
    : null;
  if (
    previous &&
    previous.staName === input.staName &&
    previous.sentAt === input.staSentAt
  ) {
    return fail(NOTHING_TO_UPDATE);
  }

  const sent = `${input.staName}, el ${formatPlainDate(input.staSentAt)}`;
  const saved = await orderRepository.registerStaShipment({
    orderId,
    actorId: user.id,
    expected: { staName: order.staName, staSentAt: order.staSentAt },
    staName: input.staName,
    staSentAt: plainDateToDbDate(input.staSentAt),
    detail: previous
      ? `Envío corregido: ${sent} (antes: ${previous.staName ?? "sin STA"}, el ${formatPlainDate(previous.sentAt)}).`
      : `Enviado a ${sent}.`,
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok(null);
}

// ── Retorno del equipo desde la marca (HU-19) ──────────────────

export const RETURN_NOT_AT_STA =
  "Solo se registra la respuesta de la marca de una orden en “Enviado a la marca”.";
export const RETURN_BEFORE_SHIPMENT = "Primero registra el envío a la marca.";

/** Acción del cuadro para cada respuesta de la marca de la HU-19. */
const RETURN_ACTION: Record<StaReturnInput["resolution"], TransitionAction> = {
  WARRANTY_APPROVED: "STA_WARRANTY_APPROVED",
  USER_FAULT: "STA_USER_FAULT",
};

/**
 * Registra la respuesta de la marca cuando el equipo regresa (HU-19): el
 * administrador de la sucursal de la orden o el ADMIN_GENERAL; DEMO nunca.
 * Solo si la orden está en ENVIADO_A_STA y ya se registró el envío; la fecha
 * de retorno no puede ser anterior a la de envío. Con "Garantía aprobada" o
 * "Falla de usuario" la orden pasa a LISTO_ENTREGA_GARANTIA (criterio 2), y
 * la resolución y la fecha quedan en el detalle y el historial (criterio 3).
 * Con "Falla de usuario" se guarda la gestión que cobra ese STA como la gestión
 * de la orden (ver `staManagement`).
 */
export async function registerStaReturn(
  user: SessionUser,
  orderId: string,
  input: StaReturnInput | StaUserFaultInput,
): Promise<ActionResult<{ status: OrderStatus }>> {
  const managementCents =
    "managementFee" in input ? input.managementFee : undefined;
  if (input.resolution === "USER_FAULT" && managementCents === undefined) {
    return fail(STA_MANAGEMENT_REQUIRED, {
      managementFee: STA_MANAGEMENT_REQUIRED,
    });
  }

  const order = await orderRepository.findOrderForShipment(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);
  if (order.status !== "ENVIADO_A_STA") return fail(RETURN_NOT_AT_STA);
  if (!order.staSentAt) return fail(RETURN_BEFORE_SHIPMENT);

  const sentAt = dbDateToPlainDate(order.staSentAt);
  if (input.returnedAt < sentAt) {
    const error = `La fecha de retorno no puede ser anterior a la fecha de envío (${formatPlainDate(sentAt)}).`;
    return fail(error, { returnedAt: error });
  }

  const transition = resolveTransition(
    order.status,
    RETURN_ACTION[input.resolution],
    "ADMIN",
  );
  if (!transition.ok) return fail(RETURN_NOT_AT_STA);

  const management =
    input.resolution === "USER_FAULT" && managementCents !== undefined
      ? await staManagement(order, managementCents)
      : null;
  const returned = `${STA_RESOLUTION_LABELS[input.resolution]}. Retorno el ${formatPlainDate(input.returnedAt)}.`;

  const saved = await orderRepository.registerStaReturn({
    orderId,
    actorId: user.id,
    expectedSentAt: order.staSentAt,
    resolution: input.resolution,
    returnedAt: plainDateToDbDate(input.returnedAt),
    toStatus: transition.to,
    detail: management ? `${returned} ${management.summary}` : returned,
    management: management?.fee ?? null,
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok({ status: transition.to });
}

/**
 * Gestión de garantía que cobra el STA (no todos tienen la misma tarifa): se
 * guarda como la gestión propia de la orden. Si cambia la que tenía la orden
 * (la propia o, si no tiene, la global), queda un ajuste de tarifa en el
 * historial con el STA como motivo.
 */
async function staManagement(
  order: {
    staName: string | null;
    managementFeeOverride: { toFixed(digits: number): string } | null;
  },
  cents: number,
): Promise<{ fee: orderRepository.StaManagementFee; summary: string }> {
  const currentCents =
    order.managementFeeOverride !== null
      ? decimalToCents(order.managementFeeOverride)
      : (await getGlobalTariffs()).managementFeeCents;
  const sta = order.staName ?? "la marca";
  return {
    fee: {
      amount: centsToDecimalString(cents),
      adjustedDetail:
        cents === currentCents
          ? null
          : `Monto de gestión: de ${formatPEN(currentCents)} a ${formatPEN(cents)}. Motivo: tarifa de gestión de ${sta}.`,
    },
    summary: `Gestión de garantía: ${formatPEN(cents)}.`,
  };
}

// ── Cotización externa de la marca (HU-28) ─────────────────────

/** La cotización de la marca espera la respuesta del cliente. */
function awaitsStaQuoteResponse(order: {
  status: OrderStatus;
  staQuoteResponse: QuoteResponse | null;
}): boolean {
  return (
    order.status === "ESPERANDO_APROB_STA" &&
    order.staQuoteResponse === "PENDING"
  );
}

/**
 * Registra la cotización externa de la marca (HU-28, criterio 1): el
 * administrador de la sucursal de la orden o el ADMIN_GENERAL; DEMO nunca.
 * Solo si la orden está en ENVIADO_A_STA y ya se registró el envío. Guarda la
 * gestión que cobra ese STA (ver `staManagement`). La orden
 * pasa a ESPERANDO_APROB_STA con la respuesta del cliente pendiente; el
 * cliente la aprueba o la rechaza desde su consulta (services/tracking.ts).
 */
export async function registerStaExternalQuote(
  user: SessionUser,
  orderId: string,
  input: StaExternalQuoteInput,
): Promise<ActionResult<{ status: OrderStatus }>> {
  const order = await orderRepository.findOrderForShipment(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);
  if (order.status !== "ENVIADO_A_STA") return fail(RETURN_NOT_AT_STA);
  if (!order.staSentAt) return fail(RETURN_BEFORE_SHIPMENT);

  const transition = resolveTransition(
    order.status,
    "STA_EXTERNAL_QUOTE",
    "ADMIN",
  );
  if (!transition.ok) return fail(RETURN_NOT_AT_STA);

  const management = await staManagement(order, input.managementFee);
  const saved = await orderRepository.registerStaExternalQuote({
    orderId,
    actorId: user.id,
    expectedSentAt: order.staSentAt,
    amount: centsToDecimalString(input.amount),
    toStatus: transition.to,
    detail: `${STA_RESOLUTION_LABELS.EXTERNAL_QUOTE}: reparación de la marca por ${formatPEN(input.amount)}. ${management.summary}`,
    management: management.fee,
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok({ status: transition.to });
}

// ── Nota de crédito de la marca (HU-29) ────────────────────────

/**
 * Registra la nota de crédito de la marca (HU-29): el administrador de la
 * sucursal de la orden o el ADMIN_GENERAL; DEMO nunca. Solo si la orden está
 * en ENVIADO_A_STA y ya se registró el envío. Se aplica como canje por un
 * producto equivalente o como saldo a favor (criterio 2), y la orden pasa a
 * CERRADO_NOTA_CREDITO, un estado final: ya no admite cambios de estado ni
 * transferencias (criterio 3). El equipo no regresa de la marca.
 */
export async function registerStaCreditNote(
  user: SessionUser,
  orderId: string,
  input: StaCreditNoteInput,
): Promise<ActionResult<{ status: OrderStatus }>> {
  const order = await orderRepository.findOrderForShipment(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);
  if (order.status !== "ENVIADO_A_STA") return fail(RETURN_NOT_AT_STA);
  if (!order.staSentAt) return fail(RETURN_BEFORE_SHIPMENT);

  const transition = resolveTransition(
    order.status,
    "STA_CREDIT_NOTE",
    "ADMIN",
  );
  if (!transition.ok) return fail(RETURN_NOT_AT_STA);

  const exchange = input.creditNoteType === "PRODUCT_EXCHANGE";
  const saved = await orderRepository.registerStaCreditNote({
    orderId,
    actorId: user.id,
    expectedSentAt: order.staSentAt,
    toStatus: transition.to,
    creditNote: exchange
      ? { type: "PRODUCT_EXCHANGE", product: input.product }
      : { type: "CREDIT_BALANCE", amount: centsToDecimalString(input.balance) },
    detail: exchange
      ? `${STA_RESOLUTION_LABELS.CREDIT_NOTE}: ${CREDIT_NOTE_TYPE_LABELS.PRODUCT_EXCHANGE.toLowerCase()} (${input.product}).`
      : `${STA_RESOLUTION_LABELS.CREDIT_NOTE}: ${CREDIT_NOTE_TYPE_LABELS.CREDIT_BALANCE.toLowerCase()} de ${formatPEN(input.balance)}.`,
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok({ status: transition.to });
}

// ── Deshacer el último cambio de estado (solo ADMIN_GENERAL) ───

export const ONLY_GENERAL_ADMIN_REVERTS =
  "Solo el administrador general puede deshacer un cambio de estado.";
export const REVERT_ON_FINISHED_ORDER =
  "No se puede deshacer el estado de una orden entregada o cerrada.";
export const NOTHING_TO_REVERT =
  "Esta orden no tiene un cambio de estado para deshacer.";

/**
 * Deshace el último cambio de estado de una orden activa (decisión del
 * cliente posterior a docs/): solo el ADMIN_GENERAL, con motivo obligatorio.
 * Vuelve al estado anterior según el historial, limpia los datos que guardó
 * el paso deshecho y lo registra como "Estado revertido".
 */
export async function revertOrderStatus(
  user: SessionUser,
  orderId: string,
  input: { expectedStatus: OrderStatus; reason: string },
): Promise<ActionResult<{ status: OrderStatus }>> {
  if (user.role === "DEMO") return fail(DEMO_READ_ONLY);
  if (user.role !== "ADMIN_GENERAL") return fail(ONLY_GENERAL_ADMIN_REVERTS);

  const order = await orderRepository.findOrderForUpdate(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);
  if (!isActiveStatus(order.status)) return fail(REVERT_ON_FINISHED_ORDER);
  if (order.status !== input.expectedStatus) return fail(ORDER_CHANGED);

  const events = await orderRepository.listStatusEvents(orderId);
  const target = previousStatus(events, order.status);
  if (!target) return fail(NOTHING_TO_REVERT);

  const cleanup = revertCleanup(target);
  const saved = await orderRepository.revertOrderStatus({
    orderId,
    actorId: user.id,
    fromStatus: order.status,
    toStatus: target,
    cleanup: cleanup.data,
    clearSettlement: clearsSettlement(order.status),
    detail: [`Motivo: ${input.reason}`, revertEffect(order.status, target)]
      .filter(Boolean)
      .join("\n"),
  });
  if (!saved) return fail(ORDER_CHANGED);
  return ok({ status: target });
}

// ── Transferencia entre sucursales (HU-24) ─────────────────────

export const TRANSFER_ON_FINISHED_ORDER =
  "No se puede transferir una orden entregada o cerrada con nota de crédito.";
export const TRANSFER_SAME_BRANCH = "Elige una sucursal distinta de la actual.";
export const TRANSFER_BRANCH_INACTIVE = "Elige una sucursal activa.";

export type TransferDestination = { id: string; name: string };

/**
 * Sucursales a las que se puede transferir la orden: activas y distintas de
 * la actual (punto 16 de docs/prompt-1.md). null si el usuario no puede verlas.
 */
export async function listTransferDestinations(
  user: SessionUser,
  currentBranchId: string,
): Promise<TransferDestination[] | null> {
  if (user.role !== "DEMO" && checkOrderAdminMutation(user, currentBranchId)) {
    return null;
  }
  const branches = await branchRepository.listBranchOptions();
  return branches
    .filter((branch) => branch.isActive && branch.id !== currentBranchId)
    .map(({ id, name }) => ({ id, name }));
}

/**
 * Transfiere la orden a otra sucursal (HU-24). La orden conserva número,
 * estado, enlace de seguimiento e historial; queda sin técnico para que el
 * administrador de destino asigne uno de su sucursal. `stillVisible` es false
 * si quien la transfirió ya no puede ver la orden (administrador de origen).
 */
export async function transferOrder(
  user: SessionUser,
  orderId: string,
  input: OrderTransferInput,
): Promise<ActionResult<{ branchName: string; stillVisible: boolean }>> {
  const order = await orderRepository.findOrderForUpdate(orderId);
  if (!order) return fail(ORDER_NOT_FOUND);

  const denied = checkOrderAdminMutation(user, order.branchId);
  if (denied) return fail(denied);

  if (!isActiveStatus(order.status)) return fail(TRANSFER_ON_FINISHED_ORDER);
  if (input.toBranchId === order.branchId) {
    return fail(TRANSFER_SAME_BRANCH, { toBranchId: TRANSFER_SAME_BRANCH });
  }
  const destination = await branchRepository.findBranchById(input.toBranchId);
  if (!destination?.isActive) {
    return fail(TRANSFER_BRANCH_INACTIVE, {
      toBranchId: TRANSFER_BRANCH_INACTIVE,
    });
  }

  const detail = [
    `De ${order.branch.name} a ${destination.name}.`,
    order.technician
      ? `Se quitó la asignación de ${order.technician.name}.`
      : null,
    `Motivo: ${input.reason}`,
  ]
    .filter(Boolean)
    .join("\n");

  const outcome = await orderRepository.transferOrder({
    orderId,
    actorId: user.id,
    expected: {
      branchId: order.branchId,
      status: order.status,
      technicianId: order.technicianId,
    },
    toBranchId: destination.id,
    detail,
  });
  if (outcome === "branch_inactive") {
    return fail(TRANSFER_BRANCH_INACTIVE, {
      toBranchId: TRANSFER_BRANCH_INACTIVE,
    });
  }
  if (outcome === "changed") return fail(ORDER_CHANGED);

  return ok({
    branchName: destination.name,
    stillVisible: canViewOrder(user, {
      branchId: destination.id,
      technicianId: null,
    }),
  });
}
