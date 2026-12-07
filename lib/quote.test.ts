import { describe, expect, it } from "vitest";

import {
  describeQuoteResponse,
  linePriceCents,
  quoteTotalCents,
  quoteTotalWithChoices,
} from "@/lib/quote";

describe("quoteTotalCents (HU-26, criterio 3)", () => {
  it("suma los servicios y la opción recomendada de cada repuesto", () => {
    expect(
      quoteTotalCents([
        { options: [{ priceCents: 8000, isRecommended: true }] },
        {
          options: [
            { priceCents: 12050, isRecommended: false },
            { priceCents: 25000, isRecommended: true },
          ],
        },
      ]),
    ).toBe(33000);
  });

  it("una línea con una sola opción cuenta con esa opción", () => {
    expect(linePriceCents([{ priceCents: 4500, isRecommended: false }])).toBe(
      4500,
    );
  });

  it("sin líneas el total es S/ 0", () => {
    expect(quoteTotalCents([])).toBe(0);
  });

  it("lanza un error si un repuesto con varias opciones no tiene recomendada", () => {
    expect(() =>
      linePriceCents([
        { priceCents: 100, isRecommended: false },
        { priceCents: 200, isRecommended: false },
      ]),
    ).toThrow(RangeError);
  });
});

describe("quoteTotalWithChoices (HU-27, criterio 2)", () => {
  const items = [
    { options: [{ id: "s", priceCents: 8000, isRecommended: true }] },
    {
      options: [
        { id: "a", priceCents: 25000, isRecommended: true },
        { id: "b", priceCents: 12050, isRecommended: false },
      ],
    },
  ];

  it("usa la opción elegida en cada repuesto", () => {
    expect(quoteTotalWithChoices(items, new Set(["b"]))).toBe(20050);
  });

  it("sin elección cuenta la recomendada", () => {
    expect(quoteTotalWithChoices(items, new Set())).toBe(33000);
  });
});

describe("describeQuoteResponse (cotización imprimible)", () => {
  it.each([
    ["PENDING", null, "Pendiente de aprobación"],
    ["APPROVED", "07/12/2026", "Aprobada el 07/12/2026"],
    ["REJECTED", "08/12/2026", "Rechazada el 08/12/2026"],
    ["APPROVED", null, "Aprobada"],
  ] as const)("%s (%s) → %s", (response, respondedOn, text) => {
    expect(describeQuoteResponse(response, respondedOn)).toBe(text);
  });
});
