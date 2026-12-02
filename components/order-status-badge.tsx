import type { OrderStatus } from "@/generated/prisma/enums";
import { ORDER_STATUS } from "@/lib/order-status";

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
