import { describe, expect, it } from "vitest";

import {
  isEmptyNewOrderDraft,
  newOrderDraftSchema,
  reentryDraftSchema,
  saveDraftSchema,
} from "@/lib/schemas/order-draft";

describe("newOrderDraftSchema (borrador de orden nueva)", () => {
  it("acepta un formulario a medias y completa lo que falta con vacíos", () => {
    const values = newOrderDraftSchema.parse({
      documentNumber: "4567",
      name: "  Rosa Quispe ",
      accessories: ["CHARGER", "CHARGER", "MOUSE"],
    });
    expect(values).toMatchObject({
      type: "",
      documentType: "DNI",
      documentNumber: "4567",
      name: "Rosa Quispe",
      reportedFault: "",
      warrantyException: false,
    });
    // Sin repetidos.
    expect(values.accessories).toEqual(["CHARGER", "MOUSE"]);
  });

  it("rechaza textos más largos que en el formulario", () => {
    expect(
      newOrderDraftSchema.safeParse({ reportedFault: "x".repeat(1001) })
        .success,
    ).toBe(false);
  });

  it.each([
    ["un accesorio desconocido", { accessories: ["TECLADO"] }],
    ["un documento con letras", { documentNumber: "12ab" }],
    ["una fecha mal escrita", { purchaseDate: "07/12/2026" }],
    ["un tipo desconocido", { type: "OTRO" }],
  ])("rechaza %s", (_case, values) => {
    expect(newOrderDraftSchema.safeParse(values).success).toBe(false);
  });
});

describe("reentryDraftSchema (borrador de reingreso)", () => {
  it("guarda la falla y lo que deja el cliente", () => {
    expect(
      reentryDraftSchema.parse({
        reportedFault: "Vuelve a calentarse",
        physicalConditions: ["SCRATCHES"],
      }),
    ).toMatchObject({
      branchId: "",
      reportedFault: "Vuelve a calentarse",
      physicalConditions: ["SCRATCHES"],
      accessories: [],
    });
  });
});

describe("saveDraftSchema", () => {
  it("un reingreso necesita la orden original", () => {
    expect(
      saveDraftSchema.safeParse({ kind: "REENTRY", values: {} }).success,
    ).toBe(false);
    expect(
      saveDraftSchema.safeParse({
        kind: "REENTRY",
        originalOrderId: "o1",
        values: {},
      }).success,
    ).toBe(true);
  });

  it("rechaza un tipo de borrador desconocido", () => {
    expect(
      saveDraftSchema.safeParse({ kind: "OTRO", values: {} }).success,
    ).toBe(false);
  });
});

describe("isEmptyNewOrderDraft", () => {
  const empty = newOrderDraftSchema.parse({});

  it("un formulario recién abierto está vacío (el DNI viene elegido)", () => {
    expect(isEmptyNewOrderDraft(empty)).toBe(true);
    expect(isEmptyNewOrderDraft({ ...empty, documentType: "RUC" })).toBe(true);
  });

  it.each([
    ["un dato escrito", { name: "Rosa" }],
    ["una casilla marcada", { accessories: ["CHARGER"] }],
    ["la excepción de la marca", { warrantyException: true }],
  ])("con %s ya no está vacío", (_case, change) => {
    expect(isEmptyNewOrderDraft({ ...empty, ...change })).toBe(false);
  });

  it("solo espacios cuenta como vacío", () => {
    expect(isEmptyNewOrderDraft({ ...empty, name: "   " })).toBe(true);
  });
});
