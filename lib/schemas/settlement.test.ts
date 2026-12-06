import { describe, expect, it } from "vitest";

import { fieldErrorsByPathFromZod } from "@/lib/validation";

import {
  DISCARD_DESCRIPTION_REQUIRED,
  DISCARD_PRICE_NOT_POSITIVE,
  discardWorkSchema,
  finishWorkSchema,
  NOTHING_EXECUTED,
  SETTLEMENT_WITHOUT_LINES,
  WORK_DETAIL_REQUIRED,
} from "./settlement";

function errors(schema: typeof finishWorkSchema, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) throw new Error("se esperaba un error");
  return fieldErrorsByPathFromZod(result.error);
}

describe("trabajo terminado con la liquidación (HU-31)", () => {
  it("con cotización aprobada: al menos una opción ejecutada y el trabajo realizado (criterio 1)", () => {
    expect(
      finishWorkSchema.parse({
        mode: "QUOTE",
        detail: " Cambio de pantalla. ",
        executedOptionIds: ["op1"],
      }),
    ).toEqual({
      mode: "QUOTE",
      detail: "Cambio de pantalla.",
      executedOptionIds: ["op1"],
    });
    expect(
      errors(finishWorkSchema, {
        mode: "QUOTE",
        detail: "",
        executedOptionIds: [],
      }),
    ).toEqual({
      detail: WORK_DETAIL_REQUIRED,
      executedOptionIds: NOTHING_EXECUTED,
    });
  });

  it("servicio directo: cada línea con descripción y precio en céntimos; S/ 0 se acepta (criterios 2 y 4)", () => {
    expect(
      finishWorkSchema.parse({
        mode: "DIRECT",
        detail: "Limpieza interna.",
        lines: [
          { type: "SERVICE", description: "Limpieza", price: "40" },
          { type: "PART", description: "Pasta térmica", price: "0" },
        ],
      }),
    ).toEqual({
      mode: "DIRECT",
      detail: "Limpieza interna.",
      lines: [
        { type: "SERVICE", description: "Limpieza", price: 4000 },
        { type: "PART", description: "Pasta térmica", price: 0 },
      ],
    });
  });

  it("servicio directo sin líneas no se permite (criterio 2)", () => {
    expect(
      errors(finishWorkSchema, { mode: "DIRECT", detail: "x", lines: [] }),
    ).toEqual({ lines: SETTLEMENT_WITHOUT_LINES });
  });

  it("no acepta precios vacíos ni negativos (criterio 4)", () => {
    expect(
      errors(finishWorkSchema, {
        mode: "DIRECT",
        detail: "x",
        lines: [
          { type: "SERVICE", description: "Limpieza", price: "" },
          { type: "PART", description: "", price: "-5" },
        ],
      }),
    ).toEqual({
      "lines.0.price": "Ingresa el precio.",
      "lines.1.description": "Describe el servicio o repuesto.",
      "lines.1.price": "El monto no puede ser negativo.",
    });
  });
});

describe("trabajo de descarte (HU-31, criterio 3)", () => {
  it("pide la descripción y un precio mayor a S/ 0", () => {
    expect(
      discardWorkSchema.parse({
        description: " Prueba de placa ",
        price: "50",
      }),
    ).toEqual({ description: "Prueba de placa", price: 5000 });

    const result = discardWorkSchema.safeParse({ description: "", price: "0" });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(fieldErrorsByPathFromZod(result.error)).toEqual({
      description: DISCARD_DESCRIPTION_REQUIRED,
      price: DISCARD_PRICE_NOT_POSITIVE,
    });
  });

  it("no acepta un precio vacío ni negativo", () => {
    expect(
      discardWorkSchema.safeParse({ description: "x", price: "" }).success,
    ).toBe(false);
    expect(
      discardWorkSchema.safeParse({ description: "x", price: "-1" }).success,
    ).toBe(false);
  });
});
