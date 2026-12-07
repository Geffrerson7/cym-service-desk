import { describe, expect, it } from "vitest";

import { backToListHref, listQueryParams, parseViewParam } from "./list-query";

describe("volver al listado sin perder filtros (HU-09, criterio 3)", () => {
  it("conserva búsqueda, filtros y página", () => {
    const params = listQueryParams(
      {
        query: "rosa",
        status: "ENVIADO_A_STA",
        type: "SERVICE",
        branchId: "b1",
        shipment: "por-enviar",
        quote: "esperando-cliente",
      },
      3,
    );
    const volver = new URLSearchParams(
      Object.entries(params).filter(
        (entry): entry is [string, string] => entry[1] !== undefined,
      ),
    ).toString();
    expect(backToListHref(volver)).toBe(
      "/ordenes?buscar=rosa&estado=ENVIADO_A_STA&tipo=SERVICE&sucursal=b1&envio=por-enviar&cotizacion=esperando-cliente&pagina=3",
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

describe("vista de Mis órdenes del técnico (HU-14)", () => {
  it("abre en tablero por defecto; solo ?vista=lista muestra la lista", () => {
    expect(parseViewParam(undefined)).toBe("tablero");
    expect(parseViewParam("tablero")).toBe("tablero");
    expect(parseViewParam("otra")).toBe("tablero");
    expect(parseViewParam(["lista", "x"])).toBe("tablero");
    expect(parseViewParam("lista")).toBe("lista");
  });

  it("la lista conserva la vista al paginar y al volver del detalle", () => {
    expect(listQueryParams({}, 2, "lista")).toMatchObject({
      vista: "lista",
      pagina: "2",
    });
    expect(listQueryParams({}, 1, "tablero").vista).toBeUndefined();
    expect(backToListHref("vista=lista&pagina=2")).toBe(
      "/ordenes?vista=lista&pagina=2",
    );
    expect(backToListHref("vista=otra")).toBe("/ordenes");
  });
});
