import { describe, expect, it } from "vitest";

import {
  canViewCustomers,
  canViewGlobalSettings,
  checkCustomerMutation,
  checkGlobalSettingsMutation,
  DEMO_READ_ONLY,
  FORBIDDEN,
} from "@/services/authorization";

describe("configuración global (sucursales, personal, tarifas y marca)", () => {
  it("la ven el administrador general y la cuenta demo", () => {
    expect(canViewGlobalSettings("ADMIN_GENERAL")).toBe(true);
    expect(canViewGlobalSettings("DEMO")).toBe(true);
    expect(canViewGlobalSettings("ADMIN_SUCURSAL")).toBe(false);
    expect(canViewGlobalSettings("TECNICO")).toBe(false);
  });

  it("solo el administrador general puede modificarla", () => {
    expect(checkGlobalSettingsMutation("ADMIN_GENERAL")).toBeNull();
    expect(checkGlobalSettingsMutation("ADMIN_SUCURSAL")).toBe(FORBIDDEN);
    expect(checkGlobalSettingsMutation("TECNICO")).toBe(FORBIDDEN);
  });

  it("la cuenta demo recibe el mensaje de solo lectura", () => {
    expect(checkGlobalSettingsMutation("DEMO")).toBe(DEMO_READ_ONLY);
  });
});

describe("sección de Clientes (HU-21, criterio 4)", () => {
  it("la ven los administradores y la cuenta demo, no los técnicos", () => {
    expect(canViewCustomers("ADMIN_GENERAL")).toBe(true);
    expect(canViewCustomers("ADMIN_SUCURSAL")).toBe(true);
    expect(canViewCustomers("DEMO")).toBe(true);
    expect(canViewCustomers("TECNICO")).toBe(false);
  });
});

describe("editar el contacto de un cliente (HU-23)", () => {
  it("lo hacen los administradores; demo es de solo lectura", () => {
    expect(checkCustomerMutation("ADMIN_GENERAL")).toBeNull();
    expect(checkCustomerMutation("ADMIN_SUCURSAL")).toBeNull();
    expect(checkCustomerMutation("DEMO")).toBe(DEMO_READ_ONLY);
    expect(checkCustomerMutation("TECNICO")).toBe(FORBIDDEN);
  });
});
