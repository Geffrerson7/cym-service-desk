import type { ButtonHTMLAttributes } from "react";

import {
  ACTION_ICONS,
  type ActionIconName,
} from "@/components/icons/action-icons";

type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "aria-label"
> & {
  icon: ActionIconName;
  /** Nombre de la acción: se muestra en el tooltip y lo leen los lectores de pantalla. */
  label: string;
  /** Contexto extra solo para lectores de pantalla (por ejemplo, el nombre de la fila). */
  srContext?: string;
  tone?: "default" | "danger";
};

/**
 * Botón de solo ícono con tooltip. El tooltip aparece al pasar el cursor y al
 * enfocar con el teclado; el nombre completo va en aria-label.
 */
export function IconButton({
  icon,
  label,
  srContext,
  tone = "default",
  type = "button",
  className,
  ...props
}: IconButtonProps) {
  const Icon = ACTION_ICONS[icon];
  return (
    <button
      type={type}
      aria-label={srContext ? `${label} ${srContext}` : label}
      className={`group relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
        tone === "danger" ? "hover:text-danger" : "hover:text-fg"
      } ${className ?? ""}`}
      {...props}
    >
      <Icon className="size-5" />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-md bg-fg px-2 py-1 text-xs font-medium whitespace-nowrap text-surface opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
      >
        {label}
      </span>
    </button>
  );
}
