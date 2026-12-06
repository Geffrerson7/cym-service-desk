import { z } from "zod";

import { amountSchema, requiredText } from "@/lib/schemas/common";

export const MAX_QUOTE_ITEMS = 20;
export const MAX_PART_OPTIONS = 5;

export const QUOTE_WITHOUT_ITEMS = "Agrega al menos un servicio o repuesto.";
export const OPTION_DESCRIPTION_REQUIRED =
  "Describe la opción (por ejemplo, la marca o la calidad).";
export const RECOMMENDED_REQUIRED = "Marca la opción recomendada.";

const serviceLineSchema = z.object({
  type: z.literal("SERVICE"),
  description: requiredText("Escribe el servicio.", 200),
  price: amountSchema("Ingresa el precio."),
});

const partOptionSchema = z.object({
  description: z
    .string({ error: OPTION_DESCRIPTION_REQUIRED })
    .trim()
    .max(120, { error: "Máximo 120 caracteres." }),
  price: amountSchema("Ingresa el precio."),
});

const partLineSchema = z
  .object({
    type: z.literal("PART"),
    description: requiredText("Escribe el repuesto.", 200),
    options: z
      .array(partOptionSchema)
      .min(1, { error: "Agrega al menos una opción." })
      .max(MAX_PART_OPTIONS, {
        error: `Máximo ${MAX_PART_OPTIONS} opciones por repuesto.`,
      }),
    /** Posición de la opción recomendada (con una sola opción, es esa). */
    recommendedIndex: z.number({ error: RECOMMENDED_REQUIRED }).int(),
  })
  .superRefine((line, context) => {
    if (line.options.length < 2) return;
    line.options.forEach((option, index) => {
      if (option.description === "") {
        context.addIssue({
          code: "custom",
          path: ["options", index, "description"],
          message: OPTION_DESCRIPTION_REQUIRED,
        });
      }
    });
    if (
      line.recommendedIndex < 0 ||
      line.recommendedIndex >= line.options.length
    ) {
      context.addIssue({
        code: "custom",
        path: ["recommendedIndex"],
        message: RECOMMENDED_REQUIRED,
      });
    }
  });

/**
 * Cotización interna (HU-26). El formulario envía los precios como texto; el
 * resultado lleva céntimos enteros y cada línea con sus opciones: un servicio
 * tiene una sola opción y un repuesto puede tener varias, con una recomendada.
 */
export const quoteSchema = z
  .object({
    items: z
      .array(z.discriminatedUnion("type", [serviceLineSchema, partLineSchema]))
      .min(1, { error: QUOTE_WITHOUT_ITEMS })
      .max(MAX_QUOTE_ITEMS, {
        error: `Máximo ${MAX_QUOTE_ITEMS} líneas por cotización.`,
      }),
  })
  .transform(({ items }) => ({
    items: items.map((line) =>
      line.type === "SERVICE"
        ? {
            type: line.type,
            description: line.description,
            options: [
              {
                description: null,
                priceCents: line.price,
                isRecommended: true,
              },
            ],
          }
        : {
            type: line.type,
            description: line.description,
            options: line.options.map((option, index) => ({
              description: option.description || null,
              priceCents: option.price,
              isRecommended:
                line.options.length === 1 || index === line.recommendedIndex,
            })),
          },
    ),
  }));

export type QuoteFormValues = z.input<typeof quoteSchema>;
export type QuoteInput = z.output<typeof quoteSchema>;

/**
 * Respuesta del cliente desde la consulta (HU-27). `selections` son las
 * opciones elegidas en los repuestos con varias opciones; el servidor
 * comprueba que pertenezcan a la cotización y que haya una por repuesto.
 */
export const quoteResponseSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"], {
    error: "Elige si apruebas o rechazas la cotización.",
  }),
  selections: z
    .array(z.string().trim().min(1).max(64))
    .max(MAX_QUOTE_ITEMS, { error: "Hay demasiadas opciones elegidas." }),
});

export type QuoteResponseInput = z.infer<typeof quoteResponseSchema>;

/**
 * Respuesta del cliente a la cotización externa de la marca (HU-28): solo
 * aprobar o rechazar; el monto lo pone la tienda, no el navegador.
 */
export const staQuoteResponseSchema = quoteResponseSchema.pick({
  decision: true,
});

export type StaQuoteResponseInput = z.infer<typeof staQuoteResponseSchema>;
