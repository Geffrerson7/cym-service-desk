import { OrderStatusBadge } from "@/components/order-status-badge";
import { formatLimaDateTime } from "@/lib/dates";
import { ORDER_EVENT_LABELS } from "@/lib/order-labels";
import type { OrderDetail } from "@/services/orders";

/**
 * Historial de la orden (HU-13): cada nota y cada cambio de estado con fecha y
 * hora, usuario, estado anterior y estado nuevo. Solo lectura: las entradas no
 * se editan ni se borran. Lo ven el técnico asignado y los administradores.
 */
export function OrderHistory({ events }: { events: OrderDetail["events"] }) {
  if (events.length === 0) {
    return <p className="text-sm text-fg-muted">Sin movimientos.</p>;
  }
  return (
    <ol className="flex flex-col gap-4">
      {events.map((event) => (
        <li
          key={event.id}
          className="flex flex-col gap-1 border-l-2 border-line pl-3 text-sm"
        >
          <p className="font-medium text-fg">
            {ORDER_EVENT_LABELS[event.type]}
          </p>
          {event.toStatus ? (
            <p className="flex flex-wrap items-center gap-1.5">
              {event.fromStatus ? (
                <>
                  <OrderStatusBadge status={event.fromStatus} />
                  <span aria-hidden="true" className="text-fg-muted">
                    →
                  </span>
                  <span className="sr-only">pasó a</span>
                </>
              ) : null}
              <OrderStatusBadge status={event.toStatus} />
            </p>
          ) : null}
          {event.detail ? (
            <p
              className={
                event.type === "NOTE_ADDED"
                  ? "rounded-lg bg-muted px-3 py-2 whitespace-pre-line text-fg"
                  : "whitespace-pre-line text-fg"
              }
            >
              {event.detail}
            </p>
          ) : null}
          <p className="text-fg-muted">
            {event.actorName} ·{" "}
            <time dateTime={event.createdAt.toISOString()}>
              {formatLimaDateTime(event.createdAt)}
            </time>
          </p>
        </li>
      ))}
    </ol>
  );
}
