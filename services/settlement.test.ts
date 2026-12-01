import { describe, expect, it } from "vitest";

import {
  calculateSettlement,
  resolveOrderTariffs,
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
