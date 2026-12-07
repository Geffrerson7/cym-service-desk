import { describe, expect, it } from "vitest";

import { getNavigation } from "@/lib/navigation";

const hrefs = (role: Parameters<typeof getNavigation>[0]) =>
  getNavigation(role).map((item) => item.href);

describe("menú según el rol (HU-01, criterio 4)", () => {
  it("el administrador general ve sucursales, personal, tarifas, marca y su cuenta", () => {
    expect(hrefs("ADMIN_GENERAL")).toEqual([
      "/",
      "/ordenes",
      "/clientes",
      "/tecnicos",
      "/configuracion/sucursales",
      "/configuracion/personal",
      "/configuracion/tarifas",
      "/configuracion/marca",
      "/configuracion/cuenta",
    ]);
  });

  it("el administrador de sucursal no ve sucursales, personal, tarifas ni marca", () => {
    expect(hrefs("ADMIN_SUCURSAL")).toEqual([
      "/",
      "/ordenes",
      "/clientes",
      "/tecnicos",
    ]);
  });

  it("el técnico ve su Inicio y sus órdenes (sin Clientes ni Técnicos)", () => {
    // HU-38: entra a su propio panel de Inicio; "Mis órdenes" sigue aparte.
    expect(hrefs("TECNICO")).toEqual(["/", "/ordenes"]);
    expect(getNavigation("TECNICO")[1]?.label).toBe("Mis órdenes");
  });

  it("la cuenta demo ve las mismas pantallas que el administrador general", () => {
    expect(hrefs("DEMO")).toEqual(hrefs("ADMIN_GENERAL"));
  });
});

describe("barra lateral", () => {
  it("cada opción tiene ícono y sección", () => {
    for (const item of getNavigation("ADMIN_GENERAL")) {
      expect(item.icon).toBeTruthy();
      expect(["operation", "settings"]).toContain(item.section);
    }
  });

  it("el técnico no ve la sección de configuración", () => {
    expect(
      getNavigation("TECNICO").some((item) => item.section === "settings"),
    ).toBe(false);
  });
});
