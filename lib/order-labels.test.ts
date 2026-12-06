import { describe, expect, it } from "vitest";

import {
  describeAccessories,
  describeConditions,
  formatActiveOrders,
  formatOrderCount,
} from "./order-labels";

describe("formatActiveOrders (HU-11)", () => {
  it("usa singular, plural y el caso sin órdenes", () => {
    expect(formatActiveOrders(0)).toBe("Sin órdenes activas");
    expect(formatActiveOrders(1)).toBe("1 orden activa");
    expect(formatActiveOrders(4)).toBe("4 órdenes activas");
  });
});

describe("formatOrderCount (HU-21)", () => {
  it("usa singular, plural y el caso sin órdenes", () => {
    expect(formatOrderCount(0)).toBe("Sin órdenes");
    expect(formatOrderCount(1)).toBe("1 orden");
    expect(formatOrderCount(5)).toBe("5 órdenes");
  });
});

describe("describeAccessories y describeConditions (HU-07)", () => {
  it('sin accesorios muestra "Sin accesorios"', () => {
    expect(describeAccessories([], null)).toBe("Sin accesorios");
  });

  it('incluye el detalle de "Otros"', () => {
    expect(describeAccessories(["CHARGER", "OTHER"], "Funda")).toBe(
      "Cargador, Otros: Funda",
    );
  });

  it("lista el estado físico o indica que no se registró", () => {
    expect(describeConditions([])).toBe("Sin registrar");
    expect(describeConditions(["SCRATCHES", "DENTS"])).toBe(
      "Rayaduras, Golpes",
    );
  });
});
