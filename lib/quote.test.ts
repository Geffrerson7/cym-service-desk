import { describe, expect, it } from "vitest";

import { linePriceCents, quoteTotalCents } from "@/lib/quote";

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
