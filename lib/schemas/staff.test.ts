import { describe, expect, it } from "vitest";

import {
  PASSWORD_NEEDS_DIGIT,
  PASSWORD_NEEDS_SPECIAL,
  PASSWORD_NEEDS_UPPERCASE,
  PASSWORD_TOO_SHORT,
  staffCreateSchema,
  staffPasswordSchema,
  staffUpdateSchema,
} from "@/lib/schemas/staff";

const valid = {
  name: "Rosa Quispe",
  email: "  Rosa.Quispe@CYM.pe ",
  password: "Clave-segura-1",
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

describe("staffUpdateSchema (edición)", () => {
  it("normaliza el correo y exige nombre, correo y rol", () => {
    expect(
      staffUpdateSchema.parse({
        name: " Ana ",
        email: " Ana@CYM.pe ",
        role: "TECNICO",
      }),
    ).toEqual({ name: "Ana", email: "ana@cym.pe", role: "TECNICO" });
    expect(
      staffUpdateSchema.safeParse({ name: "", email: "x", role: "DEMO" })
        .success,
    ).toBe(false);
  });

  it("no permite convertir una cuenta en administrador general ni demo", () => {
    for (const role of ["ADMIN_GENERAL", "DEMO"]) {
      expect(
        staffUpdateSchema.safeParse({ name: "Ana", email: "a@cym.pe", role })
          .success,
      ).toBe(false);
    }
  });
});

describe("staffPasswordSchema (restablecer contraseña)", () => {
  function errorOf(password: string) {
    const result = staffPasswordSchema.safeParse({ password });
    return result.success ? null : result.error.issues[0]?.message;
  }

  it("exige al menos 8 caracteres", () => {
    expect(errorOf("")).toBe("Ingresa la nueva contraseña.");
    expect(errorOf("C-1")).toBe(PASSWORD_TOO_SHORT);
    expect(errorOf("Clave-s1")).toBeNull();
  });

  it("exige al menos una letra mayúscula", () => {
    expect(errorOf("clave-segura-1")).toBe(PASSWORD_NEEDS_UPPERCASE);
    // La Ñ y las mayúsculas con tilde también cuentan.
    expect(errorOf("ñandú-Ño-1")).toBeNull();
    expect(errorOf("árbol-Ú-12")).toBeNull();
  });

  it("exige al menos un número", () => {
    expect(errorOf("Clave-segura")).toBe(PASSWORD_NEEDS_DIGIT);
  });

  it("exige al menos un carácter especial", () => {
    expect(errorOf("Clavesegura1")).toBe(PASSWORD_NEEDS_SPECIAL);
    // Las letras con tilde, la ñ y los espacios no cuentan como especiales.
    expect(errorOf("Contraseña 1")).toBe(PASSWORD_NEEDS_SPECIAL);
  });

  it.each([
    "Clave-segura-1",
    "Señal#2026",
    "Abc12345!",
    "P@ssw0rd",
    "1234567_A",
  ])("acepta %s", (password) => {
    expect(errorOf(password)).toBeNull();
  });
});
