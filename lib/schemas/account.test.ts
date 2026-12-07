import { describe, expect, it } from "vitest";

import { fieldErrorsFromZod } from "@/lib/validation";

import {
  accountUpdateSchema,
  PASSWORDS_DO_NOT_MATCH,
  passwordChangeSchema,
  SAME_PASSWORD,
} from "./account";
import {
  PASSWORD_NEEDS_SPECIAL,
  PASSWORD_NEEDS_UPPERCASE,
  PASSWORD_TOO_SHORT,
} from "./staff";

describe("datos de la cuenta", () => {
  it("limpia el nombre y pasa el correo a minúsculas", () => {
    expect(
      accountUpdateSchema.parse({ name: " Dueño ", email: " Dueno@CYM.pe " }),
    ).toEqual({ name: "Dueño", email: "dueno@cym.pe" });
  });

  it("exige un correo válido", () => {
    expect(
      accountUpdateSchema.safeParse({ name: "Dueño", email: "dueno" }).success,
    ).toBe(false);
  });
});

describe("cambio de contraseña", () => {
  const valid = {
    currentPassword: "Actual-123",
    newPassword: "Nueva-12345",
    confirmPassword: "Nueva-12345",
  };
  const errorsOf = (input: unknown) => {
    const result = passwordChangeSchema.safeParse(input);
    return result.success ? {} : fieldErrorsFromZod(result.error);
  };

  it("acepta la actual y la nueva repetida", () => {
    expect(passwordChangeSchema.safeParse(valid).success).toBe(true);
  });

  it("la nueva debe tener 8 caracteres, coincidir y ser distinta de la actual", () => {
    expect(
      errorsOf({ ...valid, newPassword: "corta", confirmPassword: "corta" })
        .newPassword,
    ).toBe(PASSWORD_TOO_SHORT);
    expect(
      errorsOf({
        ...valid,
        newPassword: "Nuevaclave1",
        confirmPassword: "Nuevaclave1",
      }).newPassword,
    ).toBe(PASSWORD_NEEDS_SPECIAL);
    expect(
      errorsOf({
        ...valid,
        newPassword: "nueva-clave-1",
        confirmPassword: "nueva-clave-1",
      }).newPassword,
    ).toBe(PASSWORD_NEEDS_UPPERCASE);
    expect(
      errorsOf({ ...valid, confirmPassword: "Otra-12345" }).confirmPassword,
    ).toBe(PASSWORDS_DO_NOT_MATCH);
    expect(
      errorsOf({
        ...valid,
        newPassword: "Actual-123",
        confirmPassword: "Actual-123",
      }).newPassword,
    ).toBe(SAME_PASSWORD);
  });
});
