import { describe, expect, it } from "vitest";

import { technicianOrderFiltersSchema } from "./technician";

describe("filtros de las órdenes de un técnico", () => {
  it("acepta estado y rango de fechas válidos", () => {
    expect(
      technicianOrderFiltersSchema.parse({
        status: "EN_DIAGNOSTICO",
        from: "2026-12-01",
        to: "2026-12-04",
      }),
    ).toEqual({
      status: "EN_DIAGNOSTICO",
      from: "2026-12-01",
      to: "2026-12-04",
    });
  });

  it("ignora valores inválidos", () => {
    expect(
      technicianOrderFiltersSchema.parse({
        status: "BORRADO",
        from: "2026-02-30",
        to: "ayer",
      }),
    ).toEqual({ status: undefined, from: undefined, to: undefined });
  });

  it("invierte el rango si desde es posterior a hasta", () => {
    expect(
      technicianOrderFiltersSchema.parse({
        from: "2026-12-04",
        to: "2026-12-01",
      }),
    ).toMatchObject({ from: "2026-12-01", to: "2026-12-04" });
  });
});
