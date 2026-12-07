import type { Role } from "@/generated/prisma/enums";

/** Ícono de cada opción (los SVG están en components/icons/nav-icons.tsx). */
export type NavIconName =
  | "home"
  | "orders"
  | "customers"
  | "technicians"
  | "branches"
  | "staff"
  | "tariffs"
  | "brand"
  | "account";

/** Grupo de la barra lateral. */
export type NavSection = "operation" | "settings";

export const NAV_SECTION_LABELS: Record<NavSection, string> = {
  operation: "Operación",
  settings: "Configuración",
};

export type NavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  section: NavSection;
};

type NavEntry = Omit<NavItem, "label"> & {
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
  {
    // Panel de inicio de cada rol (HU-36 a HU-38); el técnico también.
    href: "/",
    label: "Inicio",
    icon: "home",
    section: "operation",
    roles: ALL,
  },
  {
    href: "/ordenes",
    label: "Órdenes",
    technicianLabel: "Mis órdenes",
    icon: "orders",
    section: "operation",
    roles: ALL,
  },
  {
    href: "/clientes",
    label: "Clientes",
    icon: "customers",
    section: "operation",
    roles: ADMINS,
  },
  {
    href: "/tecnicos",
    label: "Técnicos",
    icon: "technicians",
    section: "operation",
    roles: ADMINS,
  },
  {
    href: "/configuracion/sucursales",
    label: "Sucursales",
    icon: "branches",
    section: "settings",
    roles: GENERAL,
  },
  {
    href: "/configuracion/personal",
    label: "Personal",
    icon: "staff",
    section: "settings",
    roles: GENERAL,
  },
  {
    href: "/configuracion/tarifas",
    label: "Tarifas",
    icon: "tariffs",
    section: "settings",
    roles: GENERAL,
  },
  {
    href: "/configuracion/marca",
    label: "Marca",
    icon: "brand",
    section: "settings",
    roles: GENERAL,
  },
  {
    // Datos, foto y contraseña de la propia cuenta del ADMIN_GENERAL.
    href: "/configuracion/cuenta",
    label: "Cuenta",
    icon: "account",
    section: "settings",
    roles: GENERAL,
  },
];

/** Opciones del menú que el servidor envía según el rol. */
export function getNavigation(role: Role): NavItem[] {
  return ENTRIES.filter((entry) => entry.roles.includes(role)).map(
    ({ href, icon, section, label, technicianLabel }) => ({
      href,
      icon,
      section,
      label: role === "TECNICO" && technicianLabel ? technicianLabel : label,
    }),
  );
}
