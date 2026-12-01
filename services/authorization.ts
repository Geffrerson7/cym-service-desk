// Reglas de permisos por rol. Se aplican SIEMPRE en el servidor;
// ocultar o deshabilitar botones en la interfaz no es suficiente.

import type { Role } from "@/generated/prisma/enums";

export const DEMO_READ_ONLY = "La cuenta demo es de solo lectura.";
export const FORBIDDEN = "No tienes permiso para realizar esta acción.";
export const NO_ACCESS = "No tienes acceso a esta sección.";

/** Sucursales, personal, tarifas y marca: ADMIN_GENERAL (y DEMO en solo lectura). */
export function canViewGlobalSettings(role: Role): boolean {
  return role === "ADMIN_GENERAL" || role === "DEMO";
}

/** null si puede modificar la configuración global; si no, el mensaje de error. */
export function checkGlobalSettingsMutation(role: Role): string | null {
  if (role === "DEMO") return DEMO_READ_ONLY;
  if (role !== "ADMIN_GENERAL") return FORBIDDEN;
  return null;
}
