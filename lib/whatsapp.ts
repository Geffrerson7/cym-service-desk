// Enlaces "wa.me" que abren WhatsApp con un mensaje ya escrito. No envían
// nada solos (los envíos automáticos están fuera del alcance del MVP): la
// persona revisa el mensaje y lo envía desde su propio WhatsApp.

import type { CustomerDocumentType } from "@/generated/prisma/enums";

const PERU_PREFIX = "51";

/** Enlace de WhatsApp a un celular peruano de 9 dígitos con el texto listo. */
export function whatsappUrl(whatsapp: string, text: string): string {
  return `https://wa.me/${PERU_PREFIX}${whatsapp}?text=${encodeURIComponent(text)}`;
}

/** "laptop Lenovo IdeaPad 3"; con el tipo "Otro", "equipo …". */
export function describeEquipmentForMessage(equipment: {
  typeName: string;
  brand: string | null;
  model: string | null;
}): string {
  const type =
    equipment.typeName === "Otro" ? "equipo" : equipment.typeName.toLowerCase();
  return [type, equipment.brand, equipment.model]
    .filter((part): part is string => Boolean(part))
    .join(" ");
}

/**
 * Mensaje para avisar al cliente que su cotización está lista: la de la
 * tienda (HU-26) o la cotización externa de la marca (HU-28, `fromBrand`).
 * Lleva el enlace de seguimiento, pero ni montos ni el número de documento:
 * para ver la cotización, el cliente escribe su DNI o RUC en la consulta.
 */
export function quoteReadyMessage(data: {
  customerName: string;
  documentType: CustomerDocumentType;
  orderNumber: string;
  equipment: string;
  branchName: string;
  trackingUrl: string;
  fromBrand?: boolean;
}): string {
  const document =
    data.documentType === "RUC" ? "el RUC de la empresa" : "tu DNI";
  const ready = data.fromBrand
    ? `La marca revisó tu ${data.equipment} (orden ${data.orderNumber}) y envió la cotización de la reparación.`
    : `La cotización de tu ${data.equipment} (orden ${data.orderNumber}) ya está lista.`;
  return [
    `Hola, ${data.customerName}. Te escribimos de CYM Computadoras e Ingeniería, sucursal ${data.branchName}.`,
    "",
    `${ready} Puedes revisarla y aprobarla o rechazarla desde este enlace:`,
    data.trackingUrl,
    "",
    `Para verla, escribe ${document}.`,
  ].join("\n");
}
