import { describe, expect, it } from "vitest";

import { isCompleteDocument, isValidRuc } from "./customer-document";

describe("isValidRuc", () => {
  it("acepta RUC con prefijo y dígito verificador válidos", () => {
    expect(isValidRuc("20601030013")).toBe(true); // empresa
    expect(isValidRuc("10460278975")).toBe(true); // persona natural con negocio
  });

  it("rechaza dígito verificador incorrecto", () => {
    expect(isValidRuc("20601030014")).toBe(false);
  });

  it("rechaza prefijos que no existen y largos distintos de 11", () => {
    expect(isValidRuc("30601030013")).toBe(false);
    expect(isValidRuc("2060103001")).toBe(false);
    expect(isValidRuc("2060103001a")).toBe(false);
  });
});

describe("isCompleteDocument", () => {
  it("DNI de 8 dígitos o RUC válido", () => {
    expect(isCompleteDocument("DNI", "12345678")).toBe(true);
    expect(isCompleteDocument("DNI", "1234567")).toBe(false);
    expect(isCompleteDocument("RUC", "20601030013")).toBe(true);
    expect(isCompleteDocument("RUC", "12345678")).toBe(false);
  });
});
