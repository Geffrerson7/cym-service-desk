import { prisma } from "@/db/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { CustomerDocumentType } from "@/generated/prisma/enums";
import type { CustomerSearch } from "@/lib/customer-search";

/** Cliente global por su documento (DNI o RUC), en cualquier sucursal. */
export function findCustomerByDocument(
  documentType: CustomerDocumentType,
  documentNumber: string,
) {
  return prisma.customer.findUnique({
    where: { documentType_documentNumber: { documentType, documentNumber } },
    select: { name: true, whatsapp: true, email: true },
  });
}

/** Filtro del listado: nombre, prefijo del documento o parte del WhatsApp. */
function customerWhere(
  search: CustomerSearch | undefined,
): Prisma.CustomerWhereInput {
  if (!search) return {};
  const or: Prisma.CustomerWhereInput[] = [
    { name: { contains: search.text, mode: "insensitive" } },
  ];
  if (search.digits) {
    or.push({ documentNumber: { startsWith: search.digits } });
  }
  if (search.whatsappDigits) {
    or.push({ whatsapp: { contains: search.whatsappDigits } });
  }
  return { OR: or };
}

export function countCustomers(search: CustomerSearch | undefined) {
  return prisma.customer.count({ where: customerWhere(search) });
}

/** Una página de clientes con su cantidad de órdenes. Orden estable: nombre e id. */
export function listCustomers(
  search: CustomerSearch | undefined,
  page: { skip: number; take: number },
) {
  return prisma.customer.findMany({
    where: customerWhere(search),
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      documentType: true,
      documentNumber: true,
      name: true,
      whatsapp: true,
      _count: { select: { orders: true } },
    },
  });
}

/** Datos del cliente para su detalle (HU-22). */
export function findCustomerById(id: string) {
  return prisma.customer.findUnique({
    where: { id },
    select: {
      id: true,
      documentType: true,
      documentNumber: true,
      name: true,
      whatsapp: true,
      email: true,
    },
  });
}

export function countCustomerOrders(customerId: string) {
  return prisma.serviceOrder.count({ where: { customerId } });
}

/**
 * Una página de las órdenes del cliente en todas las sucursales, de la más
 * reciente a la más antigua. Orden estable: fecha de ingreso e id.
 */
export function listCustomerOrders(
  customerId: string,
  page: { skip: number; take: number },
) {
  return prisma.serviceOrder.findMany({
    where: { customerId },
    orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      status: true,
      receivedAt: true,
      branchId: true,
      technicianId: true,
      brand: true,
      model: true,
      branch: { select: { name: true } },
      equipmentType: { select: { name: true } },
    },
  });
}

/** Cambia solo el WhatsApp y el correo. false si el cliente no existe. */
export async function updateCustomerContact(
  id: string,
  data: { whatsapp: string; email: string | null },
): Promise<boolean> {
  const { count } = await prisma.customer.updateMany({
    where: { id },
    data: { whatsapp: data.whatsapp, email: data.email },
  });
  return count > 0;
}
