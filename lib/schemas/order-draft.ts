// Borradores de orden (decisión del cliente posterior a docs/). Un borrador
// guarda el formulario a medias: acepta campos vacíos o incompletos, pero
// limita largos y valores, porque llega del navegador. Al registrar la orden
// se aplica la validación completa de siempre (lib/schemas/order.ts).

import { z } from "zod";

import { Accessory, PhysicalCondition } from "@/generated/prisma/enums";

export const DRAFT_EMPTY =
  "El borrador está vacío: completa al menos un dato antes de guardarlo.";

/** Texto opcional del borrador: recortado y con el mismo largo máximo del formulario. */
function draftText(max: number) {
  return z
    .string({ error: "Revisa los datos del borrador." })
    .trim()
    .max(max, { error: `Máximo ${max} caracteres.` })
    .default("");
}

/** Lista de opciones conocidas, sin repetir (las desconocidas se rechazan). */
function draftOptions<T extends Record<string, string>>(values: T) {
  return z
    .array(z.enum(values, { error: "Revisa las opciones marcadas." }))
    .max(Object.keys(values).length)
    .default([])
    .transform((items) => [...new Set(items)]);
}

/** Accesorios, estado físico y observaciones: comunes a la orden y al reingreso. */
const intakeFields = {
  reportedFault: draftText(1000),
  accessories: draftOptions(Accessory),
  accessoriesOther: draftText(120),
  physicalConditions: draftOptions(PhysicalCondition),
  physicalNotes: draftText(500),
};

/** Formulario "Nueva orden" a medias (sin fotos). */
export const newOrderDraftSchema = z.object({
  type: z.enum(["", "SERVICE", "WARRANTY"]).default(""),
  branchId: draftText(40),
  documentType: z.enum(["DNI", "RUC"]).default("DNI"),
  documentNumber: z
    .string()
    .trim()
    .regex(/^\d{0,11}$/, { error: "El documento solo lleva números." })
    .default(""),
  name: draftText(120),
  whatsapp: draftText(20),
  email: draftText(254),
  equipmentTypeId: draftText(40),
  brand: draftText(60),
  model: draftText(60),
  serialNumber: draftText(60),
  ...intakeFields,
  purchaseReceipt: draftText(30),
  purchaseDate: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, { error: "Revisa la fecha de compra." })
    .default(""),
  warrantyMonths: z
    .string()
    .trim()
    .regex(/^\d{0,3}$/, { error: "Revisa el plazo de garantía." })
    .default(""),
  warrantyException: z.boolean().default(false),
});

export type NewOrderDraftValues = z.output<typeof newOrderDraftSchema>;

/** Formulario "Registrar reingreso" a medias (sin fotos). */
export const reentryDraftSchema = z.object({
  branchId: draftText(40),
  ...intakeFields,
});

export type ReentryDraftValues = z.output<typeof reentryDraftSchema>;

/** id de Prisma (cuid) que llega del navegador. */
const idSchema = z.string().trim().min(1).max(40);

/** Lo que envía "Guardar borrador". */
export const saveDraftSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("NEW_ORDER"),
    draftId: idSchema.optional(),
    values: newOrderDraftSchema,
  }),
  z.object({
    kind: z.literal("REENTRY"),
    draftId: idSchema.optional(),
    originalOrderId: idSchema,
    values: reentryDraftSchema,
  }),
]);

export type SaveDraftInput = z.output<typeof saveDraftSchema>;

/**
 * ¿Tiene algo que valga la pena guardar? El tipo de documento ya viene
 * elegido por defecto, así que no cuenta.
 */
export function isEmptyNewOrderDraft(
  values: Readonly<Record<string, string | boolean | readonly string[]>>,
): boolean {
  return Object.entries(values).every(([field, value]) => {
    if (field === "documentType") return true;
    if (typeof value === "boolean") return !value;
    return typeof value === "string" ? value.trim() === "" : value.length === 0;
  });
}
