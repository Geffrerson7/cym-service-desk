import { describe, expect, it } from "vitest";

import { branchFiltersSchema, branchSchema } from "@/lib/schemas/branch";
import { whatsappSchema } from "@/lib/schemas/common";

const valid = {
  name: "Trujillo Centro",
  prefix: "tru",
  address: "Jr. Pizarro 123, Trujillo",
  whatsapp: "987 654 321",
  openingSchedule: [
    { day: 1, opens: "09:00", closes: "18:00" },
    { day: 6, opens: "09:00", closes: "13:00" },
  ],
};

describe("branchSchema (HU-02)", () => {
  it("acepta una sucursal válida y normaliza prefijo y WhatsApp", () => {
    expect(branchSchema.parse(valid)).toEqual({
      ...valid,
      prefix: "TRU",
      whatsapp: "987654321",
    });
  });

  it.each(["name", "prefix", "address", "whatsapp"] as const)(
    "el campo %s es obligatorio",
    (field) => {
      const result = branchSchema.safeParse({ ...valid, [field]: "   " });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual([field]);
    },
  );

  it("exige al menos un día en el horario de atención", () => {
    const result = branchSchema.safeParse({ ...valid, openingSchedule: [] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["openingSchedule"]);
  });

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

describe("branchFiltersSchema (búsqueda por nombre)", () => {
  it("recorta la búsqueda", () => {
    expect(branchFiltersSchema.parse({ query: "  Centro " })).toEqual({
      query: "Centro",
    });
  });

  it.each([undefined, "", "   ", "x".repeat(81)])(
    "ignora %j: lista todas las sucursales",
    (query) => {
      expect(branchFiltersSchema.parse({ query })).toEqual({
        query: undefined,
      });
    },
  );
});
