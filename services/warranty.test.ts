import { describe, expect, it } from "vitest";

import {
  decideWarrantyIntake,
  evaluateProductWarranty,
  evaluateServiceWarranty,
} from "@/services/warranty";

describe("garantía de producto (HU-16)", () => {
  it("está vigente si la fecha de ingreso es anterior al vencimiento", () => {
    expect(
      evaluateProductWarranty({
        purchaseDate: "2026-01-10",
        warrantyMonths: 12,
        intakeDate: "2026-11-30",
        brandException: false,
      }),
    ).toEqual({
      isValid: true,
      expiresOn: "2027-01-10",
      nextStatus: "EVALUACION_GARANTIA",
    });
  });

  it("el mismo día del vencimiento sigue vigente (no 'supera' el plazo)", () => {
    const result = evaluateProductWarranty({
      purchaseDate: "2025-11-30",
      warrantyMonths: 12,
      intakeDate: "2026-11-30",
      brandException: false,
    });
    expect(result.isValid).toBe(true);
    expect(result.nextStatus).toBe("EVALUACION_GARANTIA");
  });

  it("un día después del vencimiento está vencida y pasa a servicio técnico", () => {
    expect(
      evaluateProductWarranty({
        purchaseDate: "2025-11-29",
        warrantyMonths: 12,
        intakeDate: "2026-11-30",
        brandException: false,
      }),
    ).toEqual({
      isValid: false,
      expiresOn: "2026-11-29",
      nextStatus: "EN_DIAGNOSTICO",
    });
  });

  it("con excepción aprobada por la marca pasa a evaluación aunque esté vencida", () => {
    const result = evaluateProductWarranty({
      purchaseDate: "2024-01-01",
      warrantyMonths: 6,
      intakeDate: "2026-11-30",
      brandException: true,
    });
    expect(result.isValid).toBe(false);
    expect(result.nextStatus).toBe("EVALUACION_GARANTIA");
  });

  it("el vencimiento se calcula siempre desde la fecha de compra (fin de mes)", () => {
    const result = evaluateProductWarranty({
      purchaseDate: "2026-01-31",
      warrantyMonths: 1,
      intakeDate: "2026-03-01",
      brandException: false,
    });
    expect(result.expiresOn).toBe("2026-02-28");
    expect(result.isValid).toBe(false);
  });

  it("rechaza plazos no positivos y fechas inválidas", () => {
    expect(() =>
      evaluateProductWarranty({
        purchaseDate: "2026-01-10",
        warrantyMonths: 0,
        intakeDate: "2026-01-11",
        brandException: false,
      }),
    ).toThrow();
    expect(() =>
      evaluateProductWarranty({
        purchaseDate: "2026-02-30",
        warrantyMonths: 12,
        intakeDate: "2026-03-01",
        brandException: false,
      }),
    ).toThrow();
  });
});

describe("garantía de servicio (HU-30)", () => {
  it("un reingreso dentro de los días configurados está en garantía", () => {
    expect(
      evaluateServiceWarranty({
        deliveredOn: "2026-10-01",
        reentryOn: "2026-11-15",
        warrantyDays: 60,
      }),
    ).toEqual({
      isWithin: true,
      daysSinceDelivery: 45,
      expiresOn: "2026-11-30",
      nextStatus: "REINGRESO_GARANTIA_SERV",
    });
  });

  it("el último día del plazo todavía está en garantía ('como máximo')", () => {
    const result = evaluateServiceWarranty({
      deliveredOn: "2026-10-01",
      reentryOn: "2026-11-30",
      warrantyDays: 60,
    });
    expect(result.daysSinceDelivery).toBe(60);
    expect(result.isWithin).toBe(true);
  });

  it("pasado el plazo ingresa como una orden normal", () => {
    expect(
      evaluateServiceWarranty({
        deliveredOn: "2026-10-01",
        reentryOn: "2026-12-01",
        warrantyDays: 60,
      }),
    ).toMatchObject({ isWithin: false, nextStatus: "INGRESADO" });
  });

  it("respeta los días configurados por el administrador general", () => {
    expect(
      evaluateServiceWarranty({
        deliveredOn: "2026-10-01",
        reentryOn: "2026-11-15",
        warrantyDays: 30,
      }).isWithin,
    ).toBe(false);
  });

  it("rechaza un reingreso con fecha anterior a la entrega", () => {
    expect(() =>
      evaluateServiceWarranty({
        deliveredOn: "2026-10-01",
        reentryOn: "2026-09-30",
        warrantyDays: 60,
      }),
    ).toThrow();
  });
});

describe("decideWarrantyIntake (HU-16)", () => {
  const base = {
    purchaseDate: "2026-01-31",
    warrantyMonths: 1,
    brandException: false,
  };

  it("vigente → WARRANTY_VALID; vencida → WARRANTY_EXPIRED; con excepción → WARRANTY_VALID", () => {
    // 31/01 + 1 mes = 28/02 (mes más corto).
    expect(decideWarrantyIntake({ ...base, intakeDate: "2026-02-28" })).toEqual(
      {
        isValid: true,
        expiresOn: "2026-02-28",
        action: "WARRANTY_VALID",
        detail: "Garantía vigente hasta el 28/02/2026.",
      },
    );
    expect(
      decideWarrantyIntake({ ...base, intakeDate: "2026-03-01" }).action,
    ).toBe("WARRANTY_EXPIRED");
    expect(
      decideWarrantyIntake({
        ...base,
        intakeDate: "2026-03-01",
        brandException: true,
      }),
    ).toMatchObject({
      isValid: false,
      action: "WARRANTY_VALID",
      detail:
        "Garantía vencida el 28/02/2026, con excepción aprobada por la marca.",
    });
  });
});
