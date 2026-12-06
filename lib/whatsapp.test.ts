import { describe, expect, it } from "vitest";

import {
  describeEquipmentForMessage,
  quoteReadyMessage,
  whatsappUrl,
} from "@/lib/whatsapp";

const base = {
  customerName: "María Pérez",
  documentType: "DNI" as const,
  orderNumber: "TRU-000123",
  equipment: "laptop Lenovo IdeaPad 3",
  branchName: "Trujillo Centro",
  trackingUrl: "https://cym.example/seguimiento/abc123",
};

describe("whatsappUrl", () => {
  it("arma el enlace wa.me con el prefijo de Perú y el texto codificado", () => {
    expect(whatsappUrl("987654321", "Hola & chau\nSí")).toBe(
      "https://wa.me/51987654321?text=Hola%20%26%20chau%0AS%C3%AD",
    );
  });
});

describe("describeEquipmentForMessage", () => {
  it("une tipo, marca y modelo", () => {
    expect(
      describeEquipmentForMessage({
        typeName: "Laptop",
        brand: "Lenovo",
        model: "IdeaPad 3",
      }),
    ).toBe("laptop Lenovo IdeaPad 3");
  });

  it("omite lo que falta y usa 'equipo' para el tipo Otro", () => {
    expect(
      describeEquipmentForMessage({
        typeName: "Otro",
        brand: null,
        model: null,
      }),
    ).toBe("equipo");
  });
});

describe("quoteReadyMessage (HU-26)", () => {
  it("incluye el saludo, la orden, el equipo y el enlace de seguimiento", () => {
    const message = quoteReadyMessage(base);
    expect(message).toContain("Hola, María Pérez.");
    expect(message).toContain("sucursal Trujillo Centro");
    expect(message).toContain(
      "La cotización de tu laptop Lenovo IdeaPad 3 (orden TRU-000123) ya está lista.",
    );
    expect(message.split("\n")).toContain(base.trackingUrl);
    expect(message).toContain("Para verla, escribe tu DNI.");
  });

  it("a una empresa le pide el RUC", () => {
    expect(quoteReadyMessage({ ...base, documentType: "RUC" })).toContain(
      "Para verla, escribe el RUC de la empresa.",
    );
  });

  it("no incluye montos", () => {
    expect(quoteReadyMessage(base)).not.toMatch(/S\/|\d+\.\d{2}/);
  });
});

describe("quoteReadyMessage con la cotización de la marca (HU-28)", () => {
  it("dice que la marca envió la cotización, sin montos", () => {
    const message = quoteReadyMessage({ ...base, fromBrand: true });
    expect(message).toContain(
      "La marca revisó tu laptop Lenovo IdeaPad 3 (orden TRU-000123) y envió la cotización de la reparación.",
    );
    expect(message.split("\n")).toContain(base.trackingUrl);
    expect(message).not.toMatch(/S\/|\d+\.\d{2}/);
  });
});
