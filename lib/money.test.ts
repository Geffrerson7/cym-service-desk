import { describe, expect, it } from "vitest";

import {
  centsToDecimalString,
  formatPEN,
  parseMoneyToCents,
} from "@/lib/money";

describe("parseMoneyToCents", () => {
  it("convierte montos con hasta 2 decimales a céntimos enteros", () => {
    expect(parseMoneyToCents("1234.50")).toBe(123450);
    expect(parseMoneyToCents("0.1")).toBe(10);
    expect(parseMoneyToCents("35")).toBe(3500);
    expect(parseMoneyToCents("0.00")).toBe(0);
  });

  it("no pierde precisión como lo haría un número decimal (0.1 + 0.2)", () => {
    const a = parseMoneyToCents("0.10") ?? Number.NaN;
    const b = parseMoneyToCents("0.20") ?? Number.NaN;
    expect(a + b).toBe(30);
  });

  it("rechaza negativos, más de 2 decimales y textos no numéricos", () => {
    expect(parseMoneyToCents("-1.00")).toBeNull();
    expect(parseMoneyToCents("1.005")).toBeNull();
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("")).toBeNull();
  });
});

describe("centsToDecimalString", () => {
  it("produce el texto que espera una columna Decimal(10, 2)", () => {
    expect(centsToDecimalString(123450)).toBe("1234.50");
    expect(centsToDecimalString(5)).toBe("0.05");
    expect(centsToDecimalString(0)).toBe("0.00");
  });
});

describe("formatPEN", () => {
  it("muestra soles con el formato de Perú", () => {
    // Intl separa "S/" del número con un espacio duro (U+00A0) para que no se partan.
    expect(formatPEN(123450)).toBe("S/ 1,234.50");
    expect(formatPEN(0)).toBe("S/ 0.00");
  });
});
