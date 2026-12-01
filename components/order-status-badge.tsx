import type { OrderStatus } from "@/generated/prisma/enums";
import { ORDER_STATUS } from "@/lib/order-status";

/** Badge del estado de la orden: siempre con texto, nunca solo color. */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { label, className } = ORDER_STATUS[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${className}`}
    >
      {label}
    </span>
  );
}
