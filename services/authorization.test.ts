import { describe, expect, it } from "vitest";

import {
  canViewGlobalSettings,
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
