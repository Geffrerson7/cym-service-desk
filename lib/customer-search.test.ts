import { describe, expect, it } from "vitest";

import { formatWhatsapp, parseCustomerSearch } from "./customer-search";

describe("parseCustomerSearch (HU-21, criterio 2)", () => {
  it("un nombre solo busca en el nombre", () => {
    expect(parseCustomerSearch("  María Pérez ")).toEqual({
      text: "María Pérez",
      digits: null,
      whatsappDigits: null,
    });
  });

  it("un número busca también en el documento y el WhatsApp", () => {
    expect(parseCustomerSearch("4567")).toEqual({
      text: "4567",
      digits: "4567",
      whatsappDigits: "4567",
    });
  });

  it("ignora espacios, guiones y paréntesis del número", () => {
    expect(parseCustomerSearch("987 654-321").digits).toBe("987654321");
    expect(parseCustomerSearch("(987) 654 321").digits).toBe("987654321");
  });

  it("quita el código de país del WhatsApp, pero no del documento", () => {
    const search = parseCustomerSearch("+51 987 654 321");
    expect(search.digits).toBe("51987654321");
    expect(search.whatsappDigits).toBe("987654321");
  });

  it("un RUC de 11 dígitos se busca tal cual", () => {
    const search = parseCustomerSearch("20131312955");
    expect(search.digits).toBe("20131312955");
    expect(search.whatsappDigits).toBe("20131312955");
  });

  it("texto con letras y números no se trata como número", () => {
    expect(parseCustomerSearch("Ana 123").digits).toBeNull();
  });
});

describe("formatWhatsapp", () => {
  it("agrupa los 9 dígitos de tres en tres", () => {
    expect(formatWhatsapp("987654321")).toBe("987 654 321");
  });

  it("deja igual un valor inesperado", () => {
    expect(formatWhatsapp("12345")).toBe("12345");
  });
});
