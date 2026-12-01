import type { Role } from "@/generated/prisma/enums";

/** Nombre del rol tal como se muestra en la interfaz. */
export const ROLE_LABELS: Record<Role, string> = {
  ADMIN_GENERAL: "Administrador general",
  ADMIN_SUCURSAL: "Administrador de sucursal",
  TECNICO: "Técnico",
  DEMO: "Demo (solo lectura)",
};
