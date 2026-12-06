// Sección de Clientes (HU-21, punto 8 de docs/prompt-1.md). Los clientes son
// globales: cualquier administrador ve a todos, sin importar la sucursal.

import type { CustomerDocumentType } from "@/generated/prisma/enums";
import { parseCustomerSearch } from "@/lib/customer-search";
import { PAGE_SIZE, type Paginated, paginate } from "@/lib/pagination";
import type { CustomerFilters } from "@/lib/schemas/customer";
import * as customerRepository from "@/repositories/customer-repository";
import type { SessionUser } from "@/services/auth";
import { canViewCustomers } from "@/services/authorization";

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
