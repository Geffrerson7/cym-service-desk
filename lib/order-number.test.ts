import { describe, expect, it } from "vitest";

import {
  formatOrderNumber,
  generateTrackingToken,
  trackingPath,
} from "./order-number";

describe("formatOrderNumber (HU-04, criterio 1)", () => {
  it("usa el prefijo de la sucursal y 6 dígitos", () => {
    expect(formatOrderNumber("TRU", 123)).toBe("TRU-000123");
    expect(formatOrderNumber("CHI", 1)).toBe("CHI-000001");
    expect(formatOrderNumber("TRU", 1234567)).toBe("TRU-1234567");
  });

  it("rechaza correlativos que no son enteros positivos", () => {
    expect(() => formatOrderNumber("TRU", 0)).toThrow(RangeError);
    expect(() => formatOrderNumber("TRU", 1.5)).toThrow(RangeError);
  });
});

describe("generateTrackingToken (HU-04, criterio 5)", () => {
  it("es largo, seguro para URL y distinto cada vez", () => {
    const tokens = new Set(
      Array.from({ length: 200 }, () => generateTrackingToken()),
    );
    expect(tokens.size).toBe(200);
    for (const token of tokens) {
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });

  it("la ruta pública usa el token, nunca el número de orden", () => {
    expect(trackingPath("abc_DEF-123")).toBe("/seguimiento/abc_DEF-123");
  });
});
