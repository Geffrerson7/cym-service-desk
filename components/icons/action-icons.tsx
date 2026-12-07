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

/** Enviar a la marca (camión) */
export function TruckIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M2 6h12v10H2Z" />
      <path d="M14 9h4.5L22 12.5V16h-8" />
      <circle cx="6.5" cy="17.5" r="1.75" />
      <circle cx="17.5" cy="17.5" r="1.75" />
    </svg>
  );
}

/** Copiar (dos hojas superpuestas) */
export function CopyIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </svg>
  );
}

/** Recibir de vuelta (bandeja con flecha hacia abajo) */
export function InboxIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M12 3v10" />
      <path d="m8 9 4 4 4-4" />
      <path d="M3 14h5l1.5 3h5L16 14h5v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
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

/** Asignar técnico (persona con "+") */
export function UserPlusIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <circle cx="8" cy="8" r="3.5" />
      <path d="M2 20a6 6 0 0 1 12 0" />
      <path d="M19 8v6" />
      <path d="M16 11h6" />
    </svg>
  );
}

/** Cambiar técnico (persona con flechas de intercambio) */
export function UserSwapIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <circle cx="8" cy="8" r="3.5" />
      <path d="M2 20a6 6 0 0 1 12 0" />
      <path d="M16 8h5" />
      <path d="m19 6 2 2-2 2" />
      <path d="M21 14h-5" />
      <path d="m18 12-2 2 2 2" />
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

/** Quitar una línea o una opción (papelera) */
export function TrashIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M9 7V4h6v3" />
    </svg>
  );
}

/** Agregar */
export function PlusIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** Cotización (hoja con monto). Trazo de Tabler "file-text-dollar". */
export function ReceiptIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M14 3v4a1 1 0 0 0 1 1h4" />
      <path d="M13 21h-6c-1.105 0 -2 -.895 -2 -2v-14c0 -1.105 .895 -2 2 -2h7l5 5v2" />
      <path d="M9 9l1 0" />
      <path d="M9 13h5.257" />
      <path d="M9 17h4.022" />
      <path d="M21 15h-2.5a1.5 1.5 0 0 0 0 3h1a1.5 1.5 0 0 1 0 3h-2.5" />
      <path d="M19 21v1" />
      <path d="M19 14v1" />
    </svg>
  );
}

/** Orden de servicio en PDF (hoja con la esquina doblada) */
export function DocumentIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h6" />
    </svg>
  );
}

/** Registrar entrega (paquete) */
export function PackageIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M12 3 3 7.5v9L12 21l9-4.5v-9Z" />
      <path d="M3 7.5 12 12l9-4.5" />
      <path d="M12 12v9" />
      <path d="m7.5 5.25 9 4.5" />
    </svg>
  );
}

/** Abrir el calendario de un campo de fecha */
export function CalendarIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}

/** Buscar (lupa) */
export function SearchIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

/** Filtrar (embudo) */
export function FilterIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M4 5h16l-6 7.5V19l-4 1.5v-8Z" />
    </svg>
  );
}

/** Aprobar (check) */
export function CheckIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

/** Rechazar (equis) */
export function XIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/** Enviar por WhatsApp (trazo "brand-whatsapp" de Tabler Icons, licencia MIT) */
export function ChatIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" />
      <path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" />
    </svg>
  );
}

export const ACTION_ICONS = {
  edit: PencilIcon,
  deactivate: BanIcon,
  reactivate: RestoreIcon,
  "change-branch": SwapIcon,
  "reset-password": KeyIcon,
  remove: TrashIcon,
} as const;

export type ActionIconName = keyof typeof ACTION_ICONS;

/** Columna del tablero que no acepta tarjetas */
export function LockIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

/** Mover una tarjeta del tablero */
export function MoveIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

/** Vista de tablero */
export function BoardIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <rect x="3" y="4" width="5" height="16" rx="1" />
      <rect x="10" y="4" width="5" height="11" rx="1" />
      <rect x="17" y="4" width="4" height="7" rx="1" />
    </svg>
  );
}

/** Vista de lista */
export function ListIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M8 6h13" />
      <path d="M8 12h13" />
      <path d="M8 18h13" />
      <path d="M3 6h.01" />
      <path d="M3 12h.01" />
      <path d="M3 18h.01" />
    </svg>
  );
}

/** Descargar el PDF de la orden */
export function DownloadIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M12 4v11" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  );
}

/** Subir una imagen (logo de la empresa) */
export function UploadIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M12 15V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 20h14" />
    </svg>
  );
}

/** Separador de las migas de pan */
export function ChevronRightIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/** Imprimir la orden */
export function PrinterIcon({ className }: IconProps) {
  return (
    <svg className={className} {...svgProps}>
      <path d="M7 9V3h10v6" />
      <rect x="3" y="9" width="18" height="8" rx="2" />
      <path d="M7 14h10v7H7z" />
    </svg>
  );
}
