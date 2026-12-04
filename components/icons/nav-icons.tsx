import type { ComponentType } from "react";

import type { NavIconName } from "@/lib/navigation";

type IconProps = { className?: string };

const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Inicio */
function HomeIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="m3 10 9-7 9 7" />
      <path d="M5 9v11h14V9" />
      <path d="M10 20v-6h4v6" />
    </svg>
  );
}

/** Órdenes de servicio */
function ClipboardIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1" />
      <path d="M9 10h6M9 14h6M9 18h3" />
    </svg>
  );
}

/** Clientes */
function UsersIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
      <path d="M18 14a6.5 6.5 0 0 1 3.5 6" />
    </svg>
  );
}

/** Técnicos */
function WrenchIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.5-.5-.5-2.5Z" />
    </svg>
  );
}

/** Sucursales */
function StoreIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M4 9 5.5 4h13L20 9" />
      <path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9" />
      <path d="M5 11v9h14v-9" />
      <path d="M10 20v-5h4v5" />
    </svg>
  );
}

/** Personal */
function BadgeIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M10 5V3h4v2" />
      <circle cx="12" cy="11" r="2.5" />
      <path d="M8 17a4 4 0 0 1 8 0" />
    </svg>
  );
}

/** Tarifas */
function CoinsIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <ellipse cx="10" cy="7" rx="6" ry="3" />
      <path d="M4 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7" />
      <path d="M8 16.8c.6.1 1.3.2 2 .2 3.3 0 6-1.3 6-3" />
      <path d="M17.5 10.3c1.5.5 2.5 1.4 2.5 2.4 0 1.7-2.7 3-6 3" />
      <path d="M4 12v5c0 1.7 2.7 3 6 3 1.1 0 2.1-.1 3-.4" />
    </svg>
  );
}

/** Marca */
function PaletteIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-.9-.6-1.3-.6-2.1 0-.9.7-1.4 1.6-1.4H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10" cy="7" r="1" />
      <circle cx="15" cy="7.5" r="1" />
    </svg>
  );
}

/** Ocultar la barra lateral */
export function SidebarCloseIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="m16 10-2 2 2 2" />
    </svg>
  );
}

/** Mostrar la barra lateral */
export function SidebarOpenIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="m14 10 2 2-2 2" />
    </svg>
  );
}

/** Abrir el menú en el celular */
export function MenuIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

/** Cuenta propia */
function UserCircleIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.2 18.4a6.5 6.5 0 0 1 11.6 0" />
    </svg>
  );
}

export const NAV_ICONS: Record<NavIconName, ComponentType<IconProps>> = {
  home: HomeIcon,
  orders: ClipboardIcon,
  customers: UsersIcon,
  technicians: WrenchIcon,
  branches: StoreIcon,
  staff: BadgeIcon,
  tariffs: CoinsIcon,
  brand: PaletteIcon,
  account: UserCircleIcon,
};
