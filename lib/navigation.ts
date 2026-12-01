import type { Role } from "@/generated/prisma/enums";

export type NavItem = { href: string; label: string };

type NavEntry = {
  href: string;
  label: string;
  /** Texto alternativo para el técnico. */
  technicianLabel?: string;
  roles: readonly Role[];
};

const ALL: readonly Role[] = [
  "ADMIN_GENERAL",
  "ADMIN_SUCURSAL",
  "TECNICO",
  "DEMO",
];
const ADMINS: readonly Role[] = ["ADMIN_GENERAL", "ADMIN_SUCURSAL", "DEMO"];
const GENERAL: readonly Role[] = ["ADMIN_GENERAL", "DEMO"];

// DEMO ve las mismas pantallas que ADMIN_GENERAL (en solo lectura).
const ENTRIES: readonly NavEntry[] = [
  { href: "/", label: "Inicio", roles: ALL },
  {
    href: "/ordenes",
    label: "Órdenes",
    technicianLabel: "Mis órdenes",
    roles: ALL,
  },
  { href: "/clientes", label: "Clientes", roles: ADMINS },
  { href: "/tecnicos", label: "Técnicos", roles: ADMINS },
  { href: "/configuracion/sucursales", label: "Sucursales", roles: GENERAL },
  { href: "/configuracion/personal", label: "Personal", roles: GENERAL },
  { href: "/configuracion/tarifas", label: "Tarifas", roles: GENERAL },
  { href: "/configuracion/marca", label: "Marca", roles: GENERAL },
];

/** Opciones del menú que el servidor envía según el rol. */
export function getNavigation(role: Role): NavItem[] {
  return ENTRIES.filter((entry) => entry.roles.includes(role)).map((entry) => ({
    href: entry.href,
    label:
      role === "TECNICO" && entry.technicianLabel
        ? entry.technicianLabel
        : entry.label,
  }));
}
