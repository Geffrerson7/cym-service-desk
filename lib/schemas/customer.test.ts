import { describe, expect, it } from "vitest";

import { customerContactSchema } from "./customer";

describe("customerContactSchema (HU-23, criterio 2)", () => {
  it("acepta WhatsApp y correo, y normaliza ambos", () => {
    expect(
      customerContactSchema.parse({
        whatsapp: "+51 987 654 321",
        email: "  Maria@Correo.PE ",
      }),
    ).toEqual({ whatsapp: "987654321", email: "maria@correo.pe" });
  });

  it("el correo vacío se guarda como null", () => {
    expect(
      customerContactSchema.parse({ whatsapp: "987654321", email: "" }).email,
    ).toBeNull();
  });

  it("el WhatsApp no puede quedar vacío", () => {
    const result = customerContactSchema.safeParse({
      whatsapp: "",
      email: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["whatsapp"]);
  });

  it("rechaza un correo con formato inválido", () => {
    const result = customerContactSchema.safeParse({
      whatsapp: "987654321",
      email: "maria@",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Ingresa un correo válido.");
  });

  it("ignora el documento y el nombre aunque lleguen", () => {
    const parsed = customerContactSchema.parse({
      whatsapp: "987654321",
      email: "",
      documentNumber: "12345678",
      name: "Otro",
    });
    expect(parsed).not.toHaveProperty("documentNumber");
    expect(parsed).not.toHaveProperty("name");
  });
});
