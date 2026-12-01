import { describe, expect, it } from "vitest";
import { z } from "zod";

import { validateFields } from "@/lib/validation";

const schema = z.object({
  name: z.string().min(1, { error: "Ingresa el nombre." }),
  code: z
    .string()
    .min(1, { error: "Ingresa el código." })
    .regex(/^\d+$/, { error: "Solo números." }),
  items: z.array(z.string()).min(1, { error: "Agrega al menos uno." }),
});

describe("validateFields", () => {
  it("es válido cuando el esquema acepta los datos", () => {
    expect(
      validateFields(schema, { name: "a", code: "1", items: ["x"] }),
    ).toEqual({ isValid: true, errors: {} });
  });

  it("devuelve solo el primer error de cada campo", () => {
    expect(validateFields(schema, { name: "", code: "", items: [] })).toEqual({
      isValid: false,
      errors: {
        name: "Ingresa el nombre.",
        code: "Ingresa el código.",
        items: "Agrega al menos uno.",
      },
    });
  });

  it("agrupa los errores anidados bajo el campo principal", () => {
    const nested = z.object({
      list: z.array(
        z.object({ value: z.string().min(2, { error: "Corto." }) }),
      ),
    });
    expect(validateFields(nested, { list: [{ value: "a" }] }).errors).toEqual({
      list: "Corto.",
    });
  });
});
