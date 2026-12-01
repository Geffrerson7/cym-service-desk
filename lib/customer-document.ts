// Documento del cliente: DNI (persona) o RUC (empresa o persona con negocio).
// Funciones puras, usadas en el servidor y en el navegador.

import type { CustomerDocumentType } from "@/generated/prisma/enums";

export const DOCUMENT_LENGTH: Record<CustomerDocumentType, number> = {
  DNI: 8,
  RUC: 11,
};

export const DOCUMENT_TYPE_LABELS: Record<CustomerDocumentType, string> = {
  DNI: "DNI (persona)",
  RUC: "RUC (empresa)",
};

/** Etiqueta del campo del nombre según el documento. */
export const CUSTOMER_NAME_LABELS: Record<CustomerDocumentType, string> = {
  DNI: "Nombre completo",
  RUC: "Razón social",
};

/** Prefijos válidos de SUNAT: 10 (persona natural), 15, 16, 17 y 20 (empresa). */
const RUC_PREFIXES = ["10", "15", "16", "17", "20"];
const RUC_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** RUC de 11 dígitos con prefijo válido y dígito verificador (módulo 11). */
export function isValidRuc(ruc: string): boolean {
  if (!/^\d{11}$/.test(ruc)) return false;
  if (!RUC_PREFIXES.includes(ruc.slice(0, 2))) return false;
  const sum = RUC_WEIGHTS.reduce(
    (total, weight, index) => total + weight * Number(ruc[index]),
    0,
  );
  const check = (11 - (sum % 11)) % 10;
  return check === Number(ruc[10]);
}

/** El número está completo para buscarlo (8 dígitos DNI, 11 RUC válido). */
export function isCompleteDocument(
  type: CustomerDocumentType,
  number: string,
): boolean {
  return type === "DNI" ? /^\d{8}$/.test(number) : isValidRuc(number);
}
