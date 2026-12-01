import { describe, expect, it } from "vitest";

import { paginate, parsePageParam } from "@/lib/pagination";

describe("parsePageParam", () => {
  it("lee el número de página de la URL", () => {
    expect(parsePageParam("3")).toBe(3);
  });

  it.each([undefined, "", "0", "-2", "abc", "1.5", ["2", "3"]])(
    "con un valor inválido (%s) usa la página 1",
    (value) => {
      expect(parsePageParam(value)).toBe(1);
    },
  );
});

describe("paginate", () => {
  it("calcula el desplazamiento y el rango mostrado", () => {
    expect(paginate({ total: 23, page: 2, pageSize: 10 })).toEqual({
      page: 2,
      pageSize: 10,
      total: 23,
      totalPages: 3,
      skip: 10,
      from: 11,
      to: 20,
    });
  });

  it("la última página muestra solo lo que queda", () => {
    expect(paginate({ total: 23, page: 3, pageSize: 10 })).toMatchObject({
      from: 21,
      to: 23,
    });
  });

  it("si la página pedida no existe, muestra la última", () => {
    expect(paginate({ total: 23, page: 9, pageSize: 10 })).toMatchObject({
      page: 3,
      skip: 20,
    });
  });

  it("sin resultados hay una sola página vacía", () => {
    expect(paginate({ total: 0, page: 4, pageSize: 10 })).toEqual({
      page: 1,
      pageSize: 10,
      total: 0,
      totalPages: 1,
      skip: 0,
      from: 0,
      to: 0,
    });
  });
});
