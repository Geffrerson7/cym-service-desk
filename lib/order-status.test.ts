import { describe, expect, it } from "vitest";

import type { OrderStatus } from "@/generated/prisma/enums";

import {
  ORDER_STATUS_LIST,
  PUBLIC_STATUS,
  publicStatusOf,
} from "./order-status";

describe("estado sencillo para el cliente (HU-20, criterio 3)", () => {
  it.each<[OrderStatus, string]>([
    ["ESPERANDO_APROBACION", "Esperando tu aprobación"],
    ["ESPERANDO_APROB_STA", "Esperando tu aprobación"],
    ["LISTO_PARA_ENTREGA", "Listo para recojo"],
    ["LISTO_ENTREGA_GARANTIA", "Listo para recojo"],
    ["ENTREGADO", "Entregado"],
    ["CERRADO_NOTA_CREDITO", "Cerrado con nota de crédito"],
  ])("%s → %s", (status, label) => {
    expect(PUBLIC_STATUS[publicStatusOf(status)].label).toBe(label);
  });

  it("cualquier otro estado es “En proceso”", () => {
    const others = ORDER_STATUS_LIST.filter(
      (status) =>
        ![
          "ESPERANDO_APROBACION",
          "ESPERANDO_APROB_STA",
          "LISTO_PARA_ENTREGA",
          "LISTO_ENTREGA_GARANTIA",
          "ENTREGADO",
          "CERRADO_NOTA_CREDITO",
        ].includes(status),
    );
    expect(others).toHaveLength(8);
    for (const status of others) {
      expect(publicStatusOf(status)).toBe("IN_PROCESS");
    }
    expect(PUBLIC_STATUS.IN_PROCESS.label).toBe("En proceso");
  });
});
