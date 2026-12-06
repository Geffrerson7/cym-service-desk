import { describe, expect, it } from "vitest";

import {
  calculateSettlement,
  resolveOrderTariffs,
  type SettlementSource,
  settlementCaseFor,
} from "@/services/settlement";

// Montos en céntimos: 3500 = S/ 35.00.
const tariffs = { minDiagnosisFeeCents: 3500, managementFeeCents: 5000 };

describe("liquidación (punto 24 de docs/prompt-1.md y HU-32)", () => {
  it("servicio aprobado y ejecutado: solo lo ejecutado, diagnóstico S/ 0", () => {
    const result = calculateSettlement(
      {
        kind: "REPAIR_EXECUTED",
        executed: [
          { description: "Cambio de pantalla", amountCents: 45000 },
          { description: "Mano de obra", amountCents: 8000 },
        ],
      },
      tariffs,
    );
    expect(result.totalCents).toBe(53000);
    expect(result.lines).toEqual([
      { concept: "Diagnóstico", amountCents: 0 },
      { concept: "Cambio de pantalla", amountCents: 45000 },
      { concept: "Mano de obra", amountCents: 8000 },
    ]);
  });

  it.each(["QUOTE_REJECTED", "NO_SOLUTION"] as const)(
    "%s sin descarte: tarifa mínima de diagnóstico",
    (kind) => {
      const result = calculateSettlement({ kind, discardWork: null }, tariffs);
      expect(result.totalCents).toBe(3500);
      expect(result.lines).toEqual([
        { concept: "Diagnóstico", amountCents: 3500 },
      ]);
    },
  );

  it.each(["QUOTE_REJECTED", "NO_SOLUTION"] as const)(
    "%s con trabajo de descarte: solo ese trabajo y se exonera el diagnóstico",
    (kind) => {
      const result = calculateSettlement(
        {
          kind,
          discardWork: {
            description: "Pruebas de descarte",
            amountCents: 2000,
          },
        },
        tariffs,
      );
      expect(result.totalCents).toBe(2000);
      expect(result.lines).toEqual([
        { concept: "Diagnóstico", amountCents: 0 },
        { concept: "Pruebas de descarte", amountCents: 2000 },
      ]);
    },
  );

  it("reingreso en garantía de servicio: diagnóstico y mano de obra S/ 0, solo repuestos nuevos", () => {
    const result = calculateSettlement(
      {
        kind: "SERVICE_WARRANTY_REENTRY",
        newParts: [{ description: "Batería nueva", amountCents: 12000 }],
      },
      tariffs,
    );
    expect(result.totalCents).toBe(12000);
    expect(result.lines).toEqual([
      { concept: "Diagnóstico", amountCents: 0 },
      { concept: "Mano de obra", amountCents: 0 },
      { concept: "Batería nueva", amountCents: 12000 },
    ]);
  });

  it("reingreso solucionado sin repuestos: S/ 0", () => {
    expect(
      calculateSettlement(
        { kind: "SERVICE_WARRANTY_REENTRY", newParts: [] },
        tariffs,
      ).totalCents,
    ).toBe(0);
  });

  it("garantía aprobada por la marca: S/ 0", () => {
    const result = calculateSettlement({ kind: "WARRANTY_APPROVED" }, tariffs);
    expect(result.totalCents).toBe(0);
    expect(result.lines).toEqual([
      { concept: "Garantía aprobada por la marca", amountCents: 0 },
    ]);
  });

  it("la marca dictamina falla de usuario: monto de gestión", () => {
    const result = calculateSettlement({ kind: "USER_FAULT" }, tariffs);
    expect(result.totalCents).toBe(5000);
    expect(result.lines).toEqual([
      { concept: "Gestión de garantía", amountCents: 5000 },
    ]);
  });

  it("cotización externa aprobada: reparación de la marca + gestión", () => {
    const result = calculateSettlement(
      { kind: "STA_QUOTE_APPROVED", staQuoteCents: 30000 },
      tariffs,
    );
    expect(result.totalCents).toBe(35000);
    expect(result.lines).toEqual([
      { concept: "Reparación de la marca", amountCents: 30000 },
      { concept: "Gestión de garantía", amountCents: 5000 },
    ]);
  });

  it("cotización externa rechazada: solo gestión", () => {
    const result = calculateSettlement({ kind: "STA_QUOTE_REJECTED" }, tariffs);
    expect(result.totalCents).toBe(5000);
  });

  it("usa las tarifas vigentes que recibe (no valores fijos)", () => {
    expect(
      calculateSettlement(
        { kind: "NO_SOLUTION", discardWork: null },
        { minDiagnosisFeeCents: 4000, managementFeeCents: 0 },
      ).totalCents,
    ).toBe(4000);
  });

  it("rechaza montos negativos o no enteros (céntimos)", () => {
    expect(() =>
      calculateSettlement(
        {
          kind: "REPAIR_EXECUTED",
          executed: [{ description: "x", amountCents: -100 }],
        },
        tariffs,
      ),
    ).toThrow();
    expect(() =>
      calculateSettlement(
        { kind: "STA_QUOTE_APPROVED", staQuoteCents: 10.5 },
        tariffs,
      ),
    ).toThrow();
  });

  it("servicio ejecutado sin ninguna línea no es válido (HU-31)", () => {
    expect(() =>
      calculateSettlement({ kind: "REPAIR_EXECUTED", executed: [] }, tariffs),
    ).toThrow();
  });

  it("usa el ajuste de diagnóstico de la orden en lugar de la tarifa global", () => {
    const orderTariffs = resolveOrderTariffs(tariffs, {
      diagnosisFeeCents: 2000,
      managementFeeCents: null,
    });
    expect(
      calculateSettlement(
        { kind: "NO_SOLUTION", discardWork: null },
        orderTariffs,
      ).totalCents,
    ).toBe(2000);
  });

  it.each(["QUOTE_REJECTED", "NO_SOLUTION"] as const)(
    "%s: el trabajo de descarte no puede valer S/ 0 (su precio lo pone el técnico)",
    (kind) => {
      expect(() =>
        calculateSettlement(
          {
            kind,
            discardWork: { description: "Pruebas de descarte", amountCents: 0 },
          },
          tariffs,
        ),
      ).toThrow("mayor a S/ 0");
    },
  );
});

describe("tarifas de la orden (ajuste por orden)", () => {
  const global = { minDiagnosisFeeCents: 3500, managementFeeCents: 5000 };

  it("sin ajustes usa las tarifas globales", () => {
    expect(
      resolveOrderTariffs(global, {
        diagnosisFeeCents: null,
        managementFeeCents: null,
      }),
    ).toEqual(global);
  });

  it("cada ajuste reemplaza solo su propia tarifa", () => {
    expect(
      resolveOrderTariffs(global, {
        diagnosisFeeCents: null,
        managementFeeCents: 8000,
      }),
    ).toEqual({ minDiagnosisFeeCents: 3500, managementFeeCents: 8000 });
  });

  it("permite exonerar una tarifa con un ajuste de S/ 0", () => {
    expect(
      resolveOrderTariffs(global, {
        diagnosisFeeCents: 0,
        managementFeeCents: null,
      }).minDiagnosisFeeCents,
    ).toBe(0);
  });

  it("rechaza ajustes negativos o con fracciones de céntimo", () => {
    expect(() =>
      resolveOrderTariffs(global, {
        diagnosisFeeCents: -1,
        managementFeeCents: null,
      }),
    ).toThrow();
    expect(() =>
      resolveOrderTariffs(global, {
        diagnosisFeeCents: null,
        managementFeeCents: 10.5,
      }),
    ).toThrow();
  });
});

describe("caso de cobro según cómo terminó la orden (HU-32)", () => {
  const base: SettlementSource = {
    status: "LISTO_PARA_ENTREGA",
    isReentry: false,
    readyFrom: "EN_REPARACION",
    staResolution: null,
    staQuote: null,
    items: [],
  };
  const service = {
    type: "SERVICE" as const,
    description: "Cambio de pantalla",
    amountCents: 8000,
  };
  const part = {
    type: "PART" as const,
    description: "Pantalla 15.6",
    amountCents: 30000,
  };
  const discard = {
    type: "DISCARD" as const,
    description: "Prueba de placa",
    amountCents: 5000,
  };

  it("trabajo terminado: lo ejecutado y diagnóstico S/ 0 (criterio 1)", () => {
    const settlementCase = settlementCaseFor({
      ...base,
      items: [service, part],
    });
    expect(settlementCase).toEqual({
      kind: "REPAIR_EXECUTED",
      executed: [
        { description: "Servicio: Cambio de pantalla", amountCents: 8000 },
        { description: "Repuesto: Pantalla 15.6", amountCents: 30000 },
      ],
    });
    if (!settlementCase) return;
    expect(calculateSettlement(settlementCase, tariffs)).toEqual({
      lines: [
        { concept: "Diagnóstico", amountCents: 0 },
        { concept: "Servicio: Cambio de pantalla", amountCents: 8000 },
        { concept: "Repuesto: Pantalla 15.6", amountCents: 30000 },
      ],
      totalCents: 38000,
    });
  });

  it("sin lo registrado por el técnico no hay cálculo (orden anterior a la HU-31)", () => {
    expect(settlementCaseFor(base)).toBeNull();
  });

  it.each([
    ["sin solución", "EN_DIAGNOSTICO", "NO_SOLUTION"],
    ["cotización rechazada", "ESPERANDO_APROBACION", "QUOTE_REJECTED"],
  ] as const)(
    "%s: diagnóstico, o solo el descarte si lo hubo (criterio 2)",
    (_case, readyFrom, kind) => {
      expect(settlementCaseFor({ ...base, readyFrom })).toEqual({
        kind,
        discardWork: null,
      });
      expect(
        settlementCaseFor({ ...base, readyFrom, items: [discard] }),
      ).toEqual({
        kind,
        discardWork: {
          description: "Trabajo de descarte: Prueba de placa",
          amountCents: 5000,
        },
      });
    },
  );

  it("reingreso: solo los repuestos nuevos; solucionado o con repuestos rechazados, S/ 0 (criterio 3)", () => {
    expect(
      settlementCaseFor({ ...base, isReentry: true, items: [service, part] }),
    ).toEqual({
      kind: "SERVICE_WARRANTY_REENTRY",
      newParts: [
        { description: "Repuesto: Pantalla 15.6", amountCents: 30000 },
      ],
    });
    for (const readyFrom of [
      "REINGRESO_GARANTIA_SERV",
      "ESPERANDO_APROBACION",
    ] as const) {
      expect(
        settlementCaseFor({ ...base, isReentry: true, readyFrom }),
      ).toEqual({ kind: "SERVICE_WARRANTY_REENTRY", newParts: [] });
    }
  });

  it("garantía: según la respuesta de la marca (criterio 4) y la cotización externa", () => {
    const warranty = {
      ...base,
      status: "LISTO_ENTREGA_GARANTIA" as const,
      readyFrom: null,
    };
    expect(
      settlementCaseFor({ ...warranty, staResolution: "WARRANTY_APPROVED" }),
    ).toEqual({ kind: "WARRANTY_APPROVED" });
    expect(
      settlementCaseFor({ ...warranty, staResolution: "USER_FAULT" }),
    ).toEqual({ kind: "USER_FAULT" });
    expect(
      settlementCaseFor({
        ...warranty,
        staResolution: "EXTERNAL_QUOTE",
        staQuote: { amountCents: 35000, response: "APPROVED" },
      }),
    ).toEqual({ kind: "STA_QUOTE_APPROVED", staQuoteCents: 35000 });
    expect(
      settlementCaseFor({
        ...warranty,
        staResolution: "EXTERNAL_QUOTE",
        staQuote: { amountCents: 35000, response: "REJECTED" },
      }),
    ).toEqual({ kind: "STA_QUOTE_REJECTED" });
  });

  it("entregada se sigue calculando; en proceso o cerrada con nota de crédito, no", () => {
    expect(
      settlementCaseFor({ ...base, status: "ENTREGADO", items: [service] }),
    ).toMatchObject({ kind: "REPAIR_EXECUTED" });
    expect(
      settlementCaseFor({ ...base, status: "EN_REPARACION", items: [service] }),
    ).toBeNull();
    expect(
      settlementCaseFor({
        ...base,
        status: "CERRADO_NOTA_CREDITO",
        staResolution: "CREDIT_NOTE",
      }),
    ).toBeNull();
  });
});
