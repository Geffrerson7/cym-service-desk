import { describe, expect, it } from "vitest";

import { NEGATIVE_AMOUNT } from "@/lib/schemas/common";
import {
  MAX_PART_OPTIONS,
  OPTION_DESCRIPTION_REQUIRED,
  QUOTE_WITHOUT_ITEMS,
  type QuoteFormValues,
  quoteResponseSchema,
  quoteSchema,
  RECOMMENDED_REQUIRED,
} from "@/lib/schemas/quote";
import { fieldErrorsByPathFromZod } from "@/lib/validation";

const service = {
  type: "SERVICE" as const,
  description: "Cambio de teclado",
  price: "80",
};
const part = {
  type: "PART" as const,
  description: "Batería",
  options: [
    { description: "Original", price: "250.00" },
    { description: "Genérica", price: "120.5" },
  ],
  recommendedIndex: 0,
};

function errorsFor(values: QuoteFormValues) {
  const result = quoteSchema.safeParse(values);
  if (result.success) throw new Error("Se esperaba un error de validación.");
  return fieldErrorsByPathFromZod(result.error);
}

describe("quoteSchema (HU-26)", () => {
  it("convierte servicios y repuestos a líneas con opciones en céntimos", () => {
    expect(quoteSchema.parse({ items: [service, part] })).toEqual({
      items: [
        {
          type: "SERVICE",
          description: "Cambio de teclado",
          options: [
            { description: null, priceCents: 8000, isRecommended: true },
          ],
        },
        {
          type: "PART",
          description: "Batería",
          options: [
            { description: "Original", priceCents: 25000, isRecommended: true },
            {
              description: "Genérica",
              priceCents: 12050,
              isRecommended: false,
            },
          ],
        },
      ],
    });
  });

  it("con una sola opción, esa es la recomendada y su descripción es opcional", () => {
    const parsed = quoteSchema.parse({
      items: [
        {
          ...part,
          options: [{ description: "  ", price: "99" }],
          recommendedIndex: 0,
        },
      ],
    });
    expect(parsed.items[0]?.options).toEqual([
      { description: null, priceCents: 9900, isRecommended: true },
    ]);
  });

  it("acepta un precio de S/ 0", () => {
    expect(
      quoteSchema.safeParse({ items: [{ ...service, price: "0" }] }).success,
    ).toBe(true);
  });

  it("no se guarda sin líneas (criterio 4)", () => {
    expect(errorsFor({ items: [] }).items).toBe(QUOTE_WITHOUT_ITEMS);
  });

  it("no se guarda con precios vacíos (criterio 4)", () => {
    const errors = errorsFor({
      items: [
        { ...service, price: " " },
        {
          ...part,
          options: [part.options[0], { description: "Genérica", price: "" }],
        },
      ],
    });
    expect(errors["items.0.price"]).toBe("Ingresa el precio.");
    expect(errors["items.1.options.1.price"]).toBe("Ingresa el precio.");
  });

  it("no se guarda con precios negativos (criterio 4)", () => {
    const errors = errorsFor({
      items: [
        { ...service, price: "-10" },
        {
          ...part,
          options: [{ description: "Original", price: "-1" }, part.options[1]],
        },
      ],
    });
    expect(errors["items.0.price"]).toBe(NEGATIVE_AMOUNT);
    expect(errors["items.1.options.0.price"]).toBe(NEGATIVE_AMOUNT);
  });

  it("pide la descripción de la línea", () => {
    const errors = errorsFor({
      items: [
        { ...service, description: "" },
        { ...part, description: "  " },
      ],
    });
    expect(errors["items.0.description"]).toBe("Escribe el servicio.");
    expect(errors["items.1.description"]).toBe("Escribe el repuesto.");
  });

  it("con varias opciones, cada una necesita su descripción", () => {
    const errors = errorsFor({
      items: [
        {
          ...part,
          options: [part.options[0], { description: "", price: "100" }],
        },
      ],
    });
    expect(errors["items.0.options.1.description"]).toBe(
      OPTION_DESCRIPTION_REQUIRED,
    );
  });

  it.each([-1, 2])(
    "rechaza la recomendada fuera de las opciones (%i)",
    (recommendedIndex) => {
      expect(
        errorsFor({ items: [{ ...part, recommendedIndex }] })[
          "items.0.recommendedIndex"
        ],
      ).toBe(RECOMMENDED_REQUIRED);
    },
  );

  it(`no acepta más de ${MAX_PART_OPTIONS} opciones por repuesto`, () => {
    const options = Array.from({ length: MAX_PART_OPTIONS + 1 }, (_, i) => ({
      description: `Opción ${i + 1}`,
      price: "10",
    }));
    expect(
      errorsFor({ items: [{ ...part, options }] })["items.0.options"],
    ).toBe(`Máximo ${MAX_PART_OPTIONS} opciones por repuesto.`);
  });

  it("no acepta un tipo de línea desconocido", () => {
    expect(
      quoteSchema.safeParse({
        items: [{ type: "DISCOUNT", description: "x", price: "1" }],
      }).success,
    ).toBe(false);
  });
});

describe("quoteResponseSchema (HU-27)", () => {
  it("acepta aprobar con opciones y rechazar sin ellas", () => {
    expect(
      quoteResponseSchema.parse({ decision: "APPROVE", selections: ["op3"] }),
    ).toEqual({ decision: "APPROVE", selections: ["op3"] });
    expect(
      quoteResponseSchema.safeParse({ decision: "REJECT", selections: [] })
        .success,
    ).toBe(true);
  });

  it("rechaza otra decisión", () => {
    expect(
      quoteResponseSchema.safeParse({ decision: "MAYBE", selections: [] })
        .success,
    ).toBe(false);
  });
});
