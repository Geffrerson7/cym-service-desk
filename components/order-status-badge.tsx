import type { OrderStatus } from "@/generated/prisma/enums";
import {
  ORDER_STATUS,
  PUBLIC_STATUS,
  type PublicStatus,
} from "@/lib/order-status";

/**
 * Badge del estado de la orden: siempre con texto, nunca solo color.
 * Con `wrap`, el texto puede partirse en dos líneas (cabeceras de columnas
 * angostas, como las del tablero); por defecto va en una sola línea.
 */
export function OrderStatusBadge({
  status,
  wrap = false,
}: {
  status: OrderStatus;
  wrap?: boolean;
}) {
  const { label, className } = ORDER_STATUS[status];
  // Clases completas y literales (Tailwind no detecta clases concatenadas).
  const layout = wrap
    ? "rounded-lg text-left text-balance"
    : "rounded-full whitespace-nowrap";
  return (
    <span
      className={`inline-flex items-center border px-2.5 py-0.5 text-xs font-medium ${layout} ${className}`}
    >
      {label}
    </span>
  );
}

/** Badge del estado en lenguaje sencillo para el cliente (vista de seguimiento). */
export function PublicStatusBadge({ status }: { status: PublicStatus }) {
  const { label, className } = PUBLIC_STATUS[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium whitespace-nowrap ${className}`}
    >
      {label}
    </span>
  );
}
