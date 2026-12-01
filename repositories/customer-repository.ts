import { prisma } from "@/db/prisma";
import type { CustomerDocumentType } from "@/generated/prisma/enums";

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
