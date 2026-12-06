import { z } from "zod";

import { CustomerDocumentType } from "@/generated/prisma/enums";
import { isValidRuc } from "@/lib/customer-document";
import { whatsappSchema } from "@/lib/schemas/common";

const emailFormat = z.email();

/** Correo opcional: vacío se guarda como null; si se escribe, debe ser válido. */
export const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(120, { error: "Máximo 120 caracteres." })
  .refine((value) => value === "" || emailFormat.safeParse(value).success, {
    error: "Ingresa un correo válido.",
  })
  .transform((value) => value || null);

const documentTypeSchema = z.enum(CustomerDocumentType, {
  error: "Elige DNI o RUC.",
});

/** Número de documento sin espacios (se valida según el tipo en refineDocument). */
const documentNumberSchema = z
  .string({ error: "Ingresa el número de documento." })
  .trim();

/**
 * Datos del cliente en la orden (HU-05). Con DNI se pide el nombre completo;
 * con RUC, la razón social (decisión del cliente, posterior a docs/).
 */
export const customerFields = {
  documentType: documentTypeSchema,
  documentNumber: documentNumberSchema,
  name: z
    .string({ error: "Ingresa el nombre." })
    .trim()
    .max(120, { error: "Máximo 120 caracteres." }),
  whatsapp: whatsappSchema,
  email: optionalEmailSchema,
};

type DocumentValue = {
  documentType: CustomerDocumentType;
  documentNumber: string;
};

/** Mensaje de error del número según el tipo de documento; null si es válido. */
export function documentNumberError({
  documentType,
  documentNumber,
}: DocumentValue): string | null {
  if (documentType === "DNI") {
    if (documentNumber === "") return "Ingresa el DNI.";
    return /^\d{8}$/.test(documentNumber)
      ? null
      : "El DNI debe tener 8 dígitos.";
  }
  if (documentNumber === "") return "Ingresa el RUC.";
  if (!/^\d{11}$/.test(documentNumber)) return "El RUC debe tener 11 dígitos.";
  return isValidRuc(documentNumber) ? null : "El RUC no es válido.";
}

function refineDocument(value: DocumentValue, context: z.RefinementCtx) {
  const error = documentNumberError(value);
  if (error) {
    context.addIssue({
      code: "custom",
      path: ["documentNumber"],
      message: error,
    });
  }
}

/** Valida el número según el tipo y exige nombre o razón social. */
export function refineCustomer(
  value: DocumentValue & { name: string },
  context: z.RefinementCtx,
) {
  refineDocument(value, context);
  if (value.name === "") {
    context.addIssue({
      code: "custom",
      path: ["name"],
      message:
        value.documentType === "RUC"
          ? "Ingresa la razón social."
          : "Ingresa el nombre del cliente.",
    });
  }
}

/** Autocompletar al escribir el documento. */
export const customerLookupSchema = z
  .object({
    documentType: documentTypeSchema,
    documentNumber: documentNumberSchema,
  })
  .superRefine(refineDocument);

/** Filtros del listado de clientes (HU-21). Valores inválidos se ignoran. */
export const customerFiltersSchema = z.object({
  query: z
    .string()
    .trim()
    .max(80)
    .transform((value) => value || undefined)
    .optional()
    .catch(undefined),
});

export type CustomerFilters = z.infer<typeof customerFiltersSchema>;

/**
 * Edición del contacto del cliente (HU-23): solo WhatsApp (obligatorio) y
 * correo (opcional). El documento y el nombre no se editan.
 */
export const customerContactSchema = z.object({
  whatsapp: whatsappSchema,
  email: optionalEmailSchema,
});

export type CustomerContactInput = z.infer<typeof customerContactSchema>;
