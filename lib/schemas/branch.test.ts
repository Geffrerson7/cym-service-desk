import { describe, expect, it } from "vitest";

import { branchSchema } from "@/lib/schemas/branch";
import { whatsappSchema } from "@/lib/schemas/common";

const valid = {
  name: "Trujillo Centro",
  prefix: "tru",
  address: "Jr. Pizarro 123, Trujillo",
  whatsapp: "987 654 321",
  openingHours: "Lun a sáb, 9:00 a 19:00",
};

describe("branchSchema (HU-02)", () => {
  it("acepta una sucursal válida y normaliza prefijo y WhatsApp", () => {
    expect(branchSchema.parse(valid)).toEqual({
      ...valid,
      prefix: "TRU",
      whatsapp: "987654321",
    });
  });

  it.each(["name", "prefix", "address", "whatsapp", "openingHours"] as const)(
    "el campo %s es obligatorio",
    (field) => {
      const result = branchSchema.safeParse({ ...valid, [field]: "   " });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual([field]);
    },
  );

  it.each(["TR", "TRUJ", "T1U", "TRÑ"])(
    "rechaza el prefijo %s (deben ser 3 letras A-Z)",
    (prefix) => {
      expect(branchSchema.safeParse({ ...valid, prefix }).success).toBe(false);
    },
  );
});

describe("whatsappSchema", () => {
  it.each([
    ["987654321", "987654321"],
    ["987 654 321", "987654321"],
    ["987-654-321", "987654321"],
    ["+51 987 654 321", "987654321"],
    ["51987654321", "987654321"],
  ])("normaliza %s → %s", (input, expected) => {
    expect(whatsappSchema.parse(input)).toBe(expected);
  });

  it.each(["", "12345678", "887654321", "9876543210", "abc"])(
    "rechaza %s (celular peruano de 9 dígitos que empieza con 9)",
    (input) => {
      expect(whatsappSchema.safeParse(input).success).toBe(false);
    },
  );
});
