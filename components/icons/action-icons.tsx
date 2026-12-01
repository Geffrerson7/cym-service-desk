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

/** Editar */
export function PencilIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

/** Desactivar */
export function BanIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="m5.6 5.6 12.8 12.8" />
    </svg>
  );
}

/** Reactivar */
export function RestoreIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

/** Cambiar de sucursal */
export function SwapIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M16 3h5v5" />
      <path d="m21 3-7 7" />
      <path d="M8 21H3v-5" />
      <path d="m3 21 7-7" />
    </svg>
  );
}

/** Restablecer contraseña */
export function KeyIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <circle cx="7.5" cy="15.5" r="4.5" />
      <path d="m10.7 12.3 9.3-9.3" />
      <path d="m16 7 3 3" />
      <path d="m18 5 2 2" />
    </svg>
  );
}

export const ACTION_ICONS = {
  edit: PencilIcon,
  deactivate: BanIcon,
  reactivate: RestoreIcon,
  "change-branch": SwapIcon,
  "reset-password": KeyIcon,
} as const;

export type ActionIconName = keyof typeof ACTION_ICONS;
