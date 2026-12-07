import { describe, expect, it } from "vitest";

import {
  HOME_CRUMB,
  ordersCrumb,
  parentCrumb,
  SETTINGS_CRUMB,
} from "@/lib/breadcrumbs";

describe("ordersCrumb", () => {
  it("dice «Mis órdenes» al técnico, como el menú", () => {
    expect(ordersCrumb("TECNICO")).toEqual({
      label: "Mis órdenes",
      href: "/ordenes",
    });
  });

  it.each(["ADMIN_GENERAL", "ADMIN_SUCURSAL", "DEMO"] as const)(
    "dice «Órdenes» a %s y conserva los filtros del listado",
    (role) => {
      expect(ordersCrumb(role, "/ordenes?estado=INGRESADO")).toEqual({
        label: "Órdenes",
        href: "/ordenes?estado=INGRESADO",
      });
    },
  );
});

describe("parentCrumb (celular: solo el nivel anterior)", () => {
  it("vuelve al nivel anterior", () => {
    expect(
      parentCrumb([
        HOME_CRUMB,
        { label: "Órdenes", href: "/ordenes" },
        { label: "TRU-000123" },
      ]),
    ).toEqual({ label: "Órdenes", href: "/ordenes" });
  });

  it("salta los niveles sin página propia", () => {
    expect(
      parentCrumb([HOME_CRUMB, SETTINGS_CRUMB, { label: "Tarifas" }]),
    ).toEqual({ label: "Inicio", href: "/" });
  });

  it("sin niveles anteriores con enlace no muestra nada", () => {
    expect(parentCrumb([{ label: "Inicio" }])).toBeNull();
    expect(parentCrumb([])).toBeNull();
  });
});
