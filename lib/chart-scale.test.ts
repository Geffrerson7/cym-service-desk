import { describe, expect, it } from "vitest";

import { niceScale } from "./chart-scale";

describe("niceScale (eje vertical de los gráficos)", () => {
  it("cantidades: marcas enteras y redondas que cubren el máximo", () => {
    expect(niceScale(3)).toEqual({ max: 3, ticks: [0, 1, 2, 3] });
    expect(niceScale(7)).toEqual({ max: 8, ticks: [0, 2, 4, 6, 8] });
    expect(niceScale(18)).toEqual({ max: 20, ticks: [0, 5, 10, 15, 20] });
    expect(niceScale(130)).toEqual({ max: 150, ticks: [0, 50, 100, 150] });
  });

  it("sin datos, un eje mínimo de 0 a 1", () => {
    expect(niceScale(0)).toEqual({ max: 1, ticks: [0, 1] });
  });

  it("montos en céntimos: marcas en soles enteros", () => {
    // S/ 410.00 → 0, S/ 200, S/ 400, S/ 600.
    expect(niceScale(41000, { unit: 100 })).toEqual({
      max: 60000,
      ticks: [0, 20000, 40000, 60000],
    });
    // Menos de un sol: el eje llega a S/ 1.
    expect(niceScale(50, { unit: 100 })).toEqual({ max: 100, ticks: [0, 100] });
  });

  it("nunca pasa de 4 intervalos", () => {
    for (const value of [1, 9, 11, 99, 101, 999, 12345]) {
      expect(niceScale(value).ticks.length).toBeLessThanOrEqual(5);
      expect(niceScale(value).max).toBeGreaterThanOrEqual(value);
    }
  });
});
