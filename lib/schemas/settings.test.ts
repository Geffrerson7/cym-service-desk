import { describe, expect, it } from "vitest";

import { fieldErrorsFromZod } from "@/lib/validation";
import {
  AMOUNT_TOO_HIGH,
  INVALID_AMOUNT,
  NEGATIVE_AMOUNT,
} from "@/lib/schemas/common";
import {
  INVALID_DAYS,
  MIN_WARRANTY_DAYS,
  showBrandNameSchema,
  tariffsSchema,
} from "@/lib/schemas/settings";

const valid = {
  minDiagnosisFee: "35.00",
  managementFee: "50",
  serviceWarrantyDays: "60",
};

function errorsFor(values: Record<string, string>) {
  const result = tariffsSchema.safeParse({ ...valid, ...values });
  if (result.success) throw new Error("Se esperaba un error de validación.");
  return fieldErrorsFromZod(result.error);
}

describe("tariffsSchema (HU-25)", () => {
  it("convierte los montos a céntimos y los días a número", () => {
    expect(
      tariffsSchema.parse({
        minDiagnosisFee: " 35.5 ",
        managementFee: "50",
        serviceWarrantyDays: " 60 ",
      }),
    ).toEqual({
      minDiagnosisFeeCents: 3550,
      managementFeeCents: 5000,
      serviceWarrantyDays: 60,
    });
  });

  it("acepta S/ 0 (sin cobro) y 1 día", () => {
    expect(
      tariffsSchema.parse({
        minDiagnosisFee: "0",
        managementFee: "0.00",
        serviceWarrantyDays: "1",
      }),
    ).toEqual({
      minDiagnosisFeeCents: 0,
      managementFeeCents: 0,
      serviceWarrantyDays: 1,
    });
  });

  it("rechaza montos negativos con un mensaje claro", () => {
    expect(errorsFor({ minDiagnosisFee: "-1" }).minDiagnosisFee).toBe(
      NEGATIVE_AMOUNT,
    );
    expect(errorsFor({ managementFee: "-0.50" }).managementFee).toBe(
      NEGATIVE_AMOUNT,
    );
  });

  it.each(["abc", "35.505", "35,50", "1,000.00", "."])(
    "rechaza el monto %s",
    (value) => {
      expect(errorsFor({ minDiagnosisFee: value }).minDiagnosisFee).toBe(
        INVALID_AMOUNT,
      );
    },
  );

  it("rechaza montos que no caben en Decimal(10, 2)", () => {
    expect(errorsFor({ managementFee: "100000000" }).managementFee).toBe(
      AMOUNT_TOO_HIGH,
    );
  });

  it.each(["0", "-5"])("rechaza %s días de garantía", (value) => {
    expect(errorsFor({ serviceWarrantyDays: value }).serviceWarrantyDays).toBe(
      MIN_WARRANTY_DAYS,
    );
  });

  it.each(["1.5", "sesenta"])("rechaza los días %s", (value) => {
    expect(errorsFor({ serviceWarrantyDays: value }).serviceWarrantyDays).toBe(
      INVALID_DAYS,
    );
  });

  it("rechaza más de 3650 días", () => {
    expect(errorsFor({ serviceWarrantyDays: "3651" }).serviceWarrantyDays).toBe(
      "Máximo 3650 días.",
    );
  });

  it.each(["minDiagnosisFee", "managementFee", "serviceWarrantyDays"])(
    "el campo %s es obligatorio",
    (field) => {
      expect(errorsFor({ [field]: "  " })[field]).toMatch(/^Ingresa /);
    },
  );
});

describe("showBrandNameSchema (HU-34, criterio 4)", () => {
  it.each([
    ["true", true],
    ["false", false],
  ])("convierte %s en booleano", (value, expected) => {
    expect(showBrandNameSchema.parse({ showBrandName: value })).toEqual({
      showBrandName: expected,
    });
  });

  it.each([null, "", "sí", "1"])("rechaza %s", (value) => {
    expect(
      showBrandNameSchema.safeParse({ showBrandName: value }).success,
    ).toBe(false);
  });
});
