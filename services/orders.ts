// Órdenes de servicio: registro (HU-04 a HU-07), listado (HU-08),
// detalle (HU-09) y asignación de técnico (HU-10).
// Permisos y reglas SIEMPRE aquí; la interfaz solo oculta o deshabilita.

import type {
  Accessory,
  CustomerDocumentType,
  OrderEventType,
  OrderStatus,
  OrderType,
  PhysicalCondition,
} from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { validateEvidencePhotos } from "@/lib/image-validation";
import { generateTrackingToken, trackingPath } from "@/lib/order-number";
import { PAGE_SIZE, type Paginated, paginate } from "@/lib/pagination";
import { type DaySchedule, parseStoredSchedule } from "@/lib/schedule";
import type { OrderCreateInput, OrderFilters } from "@/lib/schemas/order";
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
  FINAL_STATUS_LIST,
  isActiveStatus,
  resolveTransition,
} from "@/services/order-state-machine";
import { findOfficialName } from "@/services/decolecta";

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
): Promise<ActionResult<{ id: string; number: string }>> {
  const denied = checkCreateOrder(user);
  if (denied) return fail(denied);

  // El ADMIN_SUCURSAL registra en su sucursal; nunca se confía en la del navegador.
  const branchId =
    user.role === "ADMIN_SUCURSAL" ? user.branchId : input.branchId;
  if (!branchId) {
    return fail(BRANCH_REQUIRED, { branchId: BRANCH_REQUIRED });
  }
  const branch = await branchRepository.findBranchById(branchId);
  if (!branch?.isActive) {
    return fail(BRANCH_NOT_ACTIVE, { branchId: BRANCH_NOT_ACTIVE });
  }

  const equipmentType = await equipmentTypeRepository.findEquipmentType(
    input.equipmentTypeId,
  );
  if (!equipmentType?.isActive) {
    return fail(EQUIPMENT_TYPE_INVALID, {
      equipmentTypeId: EQUIPMENT_TYPE_INVALID,
    });
  }

  const photoCheck = validateEvidencePhotos(photos);
  if (!photoCheck.ok)
    return fail(photoCheck.error, { photos: photoCheck.error });
  if (photos.length > 0 && !isMediaConfigured()) {
    return fail(MEDIA_UNAVAILABLE, { photos: MEDIA_UNAVAILABLE });
  }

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
    });
    return ok(order);
  } catch (error) {
    await deleteUploaded(photoPublicIds, user.id);
    throw error;
  }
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
  };
};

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
  const canMutate = checkOrderAdminMutation(user, order.branchId) === null;
  const activeOrder = isActiveStatus(order.status);
  const media = isMediaConfigured();

  return {
    status: "ok",
    order: {
      id: order.id,
      number: order.number,
      type: order.type,
      status: order.status,
      receivedAt: order.receivedAt,
      branch: {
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
      },
    },
  };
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
