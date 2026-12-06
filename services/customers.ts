// Sección de Clientes (HU-21, punto 8 de docs/prompt-1.md). Los clientes son
// globales: cualquier administrador ve a todos, sin importar la sucursal.

import type {
  CustomerDocumentType,
  OrderStatus,
} from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { parseCustomerSearch } from "@/lib/customer-search";
import { PAGE_SIZE, type Paginated, paginate } from "@/lib/pagination";
import type {
  CustomerContactInput,
  CustomerFilters,
} from "@/lib/schemas/customer";
import * as customerRepository from "@/repositories/customer-repository";
import type { SessionUser } from "@/services/auth";
import {
  canViewCustomers,
  canViewOrder,
  checkCustomerMutation,
} from "@/services/authorization";

export const CUSTOMER_NOT_FOUND = "No se encontró el cliente.";

export type CustomerListItem = {
  id: string;
  name: string;
  documentType: CustomerDocumentType;
  documentNumber: string;
  whatsapp: string;
  orderCount: number;
};

/**
 * Una página de clientes, filtrada por nombre, DNI o RUC y WhatsApp
 * (HU-21, criterios 1 y 2). null si el usuario no puede ver la sección.
 */
export async function listCustomers(
  user: SessionUser,
  filters: CustomerFilters,
  page: number,
): Promise<Paginated<CustomerListItem> | null> {
  if (!canViewCustomers(user.role)) return null;

  const search = filters.query ? parseCustomerSearch(filters.query) : undefined;
  // Una página inexistente muestra la última.
  const pagination = paginate({
    total: await customerRepository.countCustomers(search),
    page,
    pageSize: PAGE_SIZE,
  });
  const customers = await customerRepository.listCustomers(search, {
    skip: pagination.skip,
    take: pagination.pageSize,
  });
  return {
    pagination,
    items: customers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      documentType: customer.documentType,
      documentNumber: customer.documentNumber,
      whatsapp: customer.whatsapp,
      orderCount: customer._count.orders,
    })),
  };
}

export type CustomerDetail = {
  id: string;
  name: string;
  documentType: CustomerDocumentType;
  documentNumber: string;
  whatsapp: string;
  email: string | null;
};

export type CustomerDetailResult =
  | { status: "ok"; customer: CustomerDetail }
  | { status: "not_found" }
  | { status: "forbidden" };

/** Datos del cliente (HU-22, criterio 1). Los técnicos no ven la sección. */
export async function getCustomerDetail(
  user: SessionUser,
  id: string,
): Promise<CustomerDetailResult> {
  if (!canViewCustomers(user.role)) return { status: "forbidden" };
  const customer = await customerRepository.findCustomerById(id);
  if (!customer) return { status: "not_found" };
  return { status: "ok", customer };
}

/**
 * Orden del historial del cliente. Las de otras sucursales van solo en resumen
 * (número, sucursal, equipo, estado y fecha): sin id ni enlace al detalle.
 */
export type CustomerOrderItem = {
  number: string;
  branchName: string;
  equipment: string;
  status: OrderStatus;
  receivedAt: Date;
  /** Enlace al detalle; null si el usuario no puede abrir la orden. */
  href: string | null;
};

/**
 * Una página de las órdenes del cliente en todas las sucursales, de la más
 * reciente a la más antigua (HU-22, criterios 1 a 3). null si el usuario no
 * puede ver la sección.
 */
export async function listCustomerOrders(
  user: SessionUser,
  customerId: string,
  page: number,
): Promise<Paginated<CustomerOrderItem> | null> {
  if (!canViewCustomers(user.role)) return null;

  const pagination = paginate({
    total: await customerRepository.countCustomerOrders(customerId),
    page,
    pageSize: PAGE_SIZE,
  });
  const orders = await customerRepository.listCustomerOrders(customerId, {
    skip: pagination.skip,
    take: pagination.pageSize,
  });
  return {
    pagination,
    items: orders.map((order) => ({
      number: order.number,
      branchName: order.branch.name,
      equipment: [order.equipmentType.name, order.brand, order.model]
        .filter(Boolean)
        .join(" · "),
      status: order.status,
      receivedAt: order.receivedAt,
      // El ADMIN_SUCURSAL abre solo las de su sucursal; el ADMIN_GENERAL y
      // DEMO, todas (criterio 3).
      href: canViewOrder(user, order) ? `/ordenes/${order.id}` : null,
    })),
  };
}

/**
 * Actualiza el WhatsApp y el correo del cliente (HU-23). Como las órdenes
 * leen al cliente por su relación, el cambio se ve en todas, de cualquier
 * sucursal (criterio 3).
 */
export async function updateCustomerContact(
  user: SessionUser,
  id: string,
  input: CustomerContactInput,
): Promise<ActionResult<null>> {
  const denied = checkCustomerMutation(user.role);
  if (denied) return fail(denied);

  const updated = await customerRepository.updateCustomerContact(id, input);
  if (!updated) return fail(CUSTOMER_NOT_FOUND);
  return ok(null);
}
