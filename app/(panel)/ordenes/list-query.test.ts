import { describe, expect, it } from "vitest";

import { backToListHref, listQueryParams } from "./list-query";

describe("volver al listado sin perder filtros (HU-09, criterio 3)", () => {
  it("conserva búsqueda, filtros y página", () => {
    const params = listQueryParams(
      { query: "rosa", status: "INGRESADO", type: "SERVICE", branchId: "b1" },
      3,
    );
    const volver = new URLSearchParams(
      Object.entries(params).filter(
        (entry): entry is [string, string] => entry[1] !== undefined,
      ),
    ).toString();
    expect(backToListHref(volver)).toBe(
      "/ordenes?buscar=rosa&estado=INGRESADO&tipo=SERVICE&sucursal=b1&pagina=3",
    );
  });

  it("sin parámetros vuelve al listado limpio", () => {
    expect(backToListHref(undefined)).toBe("/ordenes");
    expect(backToListHref(["a", "b"])).toBe("/ordenes");
  });

  it("no permite redirigir a otro sitio ni agregar parámetros desconocidos", () => {
    expect(backToListHref("https://malicioso.example")).toBe("/ordenes");
    expect(backToListHref("//malicioso.example?buscar=x")).toBe("/ordenes");
    expect(backToListHref("buscar=x&next=https://malicioso.example")).toBe(
      "/ordenes?buscar=x",
    );
  });
});
