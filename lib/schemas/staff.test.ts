import { describe, expect, it } from "vitest";

import { staffCreateSchema } from "@/lib/schemas/staff";

const valid = {
  name: "Rosa Quispe",
  email: "  Rosa.Quispe@CYM.pe ",
  password: "clave-segura-1",
  role: "TECNICO",
  branchId: "b1",
};

describe("staffCreateSchema (HU-03, criterio 1)", () => {
  it("acepta una cuenta válida y normaliza el correo", () => {
    expect(staffCreateSchema.parse(valid)).toEqual({
      ...valid,
      email: "rosa.quispe@cym.pe",
    });
  });

  it.each(["name", "email", "password", "role", "branchId"] as const)(
    "el campo %s es obligatorio",
    (field) => {
      const result = staffCreateSchema.safeParse({ ...valid, [field]: "" });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual([field]);
    },
  );

  it("la contraseña inicial tiene al menos 8 caracteres", () => {
    expect(
      staffCreateSchema.safeParse({ ...valid, password: "corta" }).success,
    ).toBe(false);
  });

  it.each(["ADMIN_GENERAL", "DEMO", "CLIENTE"])(
    "no permite crear cuentas con el rol %s",
    (role) => {
      expect(staffCreateSchema.safeParse({ ...valid, role }).success).toBe(
        false,
      );
    },
  );
});
