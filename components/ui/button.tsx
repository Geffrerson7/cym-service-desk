import type { ButtonHTMLAttributes } from "react";

import { Spinner } from "./spinner";

export type ButtonVariant =
  "primary" | "secondary" | "danger" | "danger-outline" | "ghost";

const BASE =
  "inline-flex cursor-pointer min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

// Clases completas y literales (Tailwind no detecta clases concatenadas).
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover",
  secondary: "border border-line bg-card text-fg hover:bg-muted",
  danger: "bg-danger text-danger-fg hover:opacity-90",
  // Neutro en reposo; rojo al pasar el cursor (por ejemplo, "Cerrar sesión").
  "danger-outline":
    "border border-line bg-card text-fg hover:border-danger hover:bg-danger hover:text-danger-fg",
  ghost: "text-fg-muted hover:bg-muted hover:text-fg",
};

/** Clases del botón, para reutilizarlas en enlaces (`<Link>`) con aspecto de botón. */
export function buttonClassName(
  variant: ButtonVariant = "primary",
  className?: string,
): string {
  return `${BASE} ${VARIANTS[variant]} ${className ?? ""}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** Acción en curso: muestra el spinner junto al texto y deshabilita el botón. */
  pending?: boolean;
};

export function Button({
  variant = "primary",
  className,
  type = "button",
  pending = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClassName(variant, className)}
      disabled={pending || disabled}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending ? <Spinner /> : null}
      {children}
    </button>
  );
}
