import type { ReactNode } from "react";

import {
  AlertCircleIcon,
  CheckCircleIcon,
  InfoCircleIcon,
} from "@/components/icons/status-icons";

export type AlertVariant = "error" | "success" | "info";

// Clases completas y literales (Tailwind no detecta clases concatenadas).
const STYLES: Record<AlertVariant, { box: string; icon: string }> = {
  error: { box: "border-danger", icon: "text-danger" },
  success: { box: "border-accent-ink", icon: "text-accent-ink" },
  info: { box: "border-line", icon: "text-accent-ink" },
};

const ICONS = {
  error: AlertCircleIcon,
  success: CheckCircleIcon,
  info: InfoCircleIcon,
} as const;

/**
 * Mensaje dentro de un formulario o pantalla. Los errores usan role="alert"
 * (se anuncian de inmediato); el resto, role="status".
 */
export function Alert({
  variant,
  children,
  className,
}: {
  variant: AlertVariant;
  children: ReactNode;
  className?: string;
}) {
  const Icon = ICONS[variant];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-lg border bg-card px-3 py-2.5 text-sm text-fg ${STYLES[variant].box} ${className ?? ""}`}
    >
      <Icon className={`mt-px size-5 shrink-0 ${STYLES[variant].icon}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
