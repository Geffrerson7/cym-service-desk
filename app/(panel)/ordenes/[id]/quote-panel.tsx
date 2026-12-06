import { ChatIcon } from "@/components/icons/action-icons";
import { Button, buttonClassName } from "@/components/ui/button";
import { formatLimaDateTime } from "@/lib/dates";
import { formatPEN } from "@/lib/money";
import { QUOTE_RESPONSE_LABELS } from "@/lib/order-labels";
import type { OrderQuote, QuoteView } from "@/services/quotes";

import { QuoteButton } from "./quote-button";

/**
 * Cotización de la orden (HU-26): servicios, repuestos con sus opciones (la
 * recomendada señalada) y el total. Los administradores la registran o la
 * corrigen mientras el cliente no responde; el técnico solo la ve.
 */
export function QuotePanel({
  orderId,
  orderNumber,
  data,
  whatsappHref,
}: {
  orderId: string;
  orderNumber: string;
  data: OrderQuote;
  /**
   * Enlace wa.me con el aviso de la cotización pendiente y el enlace de
   * seguimiento; null si no aplica (sin cotización pendiente o sin permiso).
   */
  whatsappHref: string | null;
}) {
  const { quote } = data;
  // Una cotización ya respondida no se corrige: se registra una nueva.
  const editingPending = quote?.response === "PENDING";
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-fg">Cotización</h2>
        {quote ? (
          <p className="text-sm font-medium text-fg">
            {QUOTE_RESPONSE_LABELS[quote.response]}
          </p>
        ) : null}
      </div>

      {quote ? (
        <QuoteDetail quote={quote} />
      ) : (
        <p className="text-sm text-fg-muted">
          {data.showEditor
            ? "Registra la cotización para que el cliente pueda aprobarla o rechazarla desde su consulta."
            : "El administrador registrará la cotización para que el cliente la apruebe o la rechace."}
        </p>
      )}

      {data.showEditor ? (
        <div className="flex flex-wrap gap-3">
          <QuoteButton
            orderId={orderId}
            orderNumber={orderNumber}
            current={editingPending ? data.formValues : null}
            partsOnly={data.partsOnly}
            disabled={!data.canEdit}
          />
          {whatsappHref ? (
            data.canEdit ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClassName("secondary", "self-start")}
              >
                <ChatIcon className="size-4" />
                Enviar por WhatsApp
                <span className="sr-only"> (se abre en una pestaña nueva)</span>
              </a>
            ) : (
              <Button variant="secondary" disabled className="self-start">
                <ChatIcon className="size-4" />
                Enviar por WhatsApp
              </Button>
            )
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function QuoteDetail({ quote }: { quote: QuoteView }) {
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col divide-y divide-line">
        {quote.items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 py-3 first:pt-0">
            {item.type === "SERVICE" ? (
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-fg">
                  <span className="text-sm text-fg-muted">Servicio · </span>
                  {item.description}
                </p>
                <p className="font-mono text-fg">
                  {formatPEN(item.options[0]?.priceCents ?? 0)}
                </p>
              </div>
            ) : (
              <>
                <p className="text-fg">
                  <span className="text-sm text-fg-muted">Repuesto · </span>
                  {item.description}
                </p>
                <ul className="flex flex-col gap-1.5 pl-4">
                  {item.options.map((option) => (
                    <li
                      key={option.id}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
                    >
                      <p className="flex flex-wrap items-center gap-2 text-sm text-fg">
                        {option.description ?? "Opción única"}
                        {item.options.length > 1 && option.isRecommended ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-fg">
                            Recomendada
                          </span>
                        ) : null}
                        {option.isSelected ? (
                          <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-fg">
                            Elegida por el cliente
                          </span>
                        ) : null}
                      </p>
                      <p className="font-mono text-sm text-fg">
                        {formatPEN(option.priceCents)}
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
        <p className="text-sm text-fg-muted">
          {quote.approvedTotalCents !== null
            ? "Total aprobado (con las opciones elegidas)"
            : quote.items.some((item) => item.options.length > 1)
              ? "Total (con las opciones recomendadas)"
              : "Total"}
        </p>
        <p className="font-mono text-xl font-semibold text-fg">
          {formatPEN(quote.approvedTotalCents ?? quote.totalCents)}
        </p>
      </div>
      <p className="text-sm text-fg-muted">
        Registrada por {quote.createdByName} el{" "}
        <time dateTime={quote.createdAt.toISOString()}>
          {formatLimaDateTime(quote.createdAt)}
        </time>
        {quote.respondedAt ? (
          <>
            {" "}
            · Respondida el{" "}
            <time dateTime={quote.respondedAt.toISOString()}>
              {formatLimaDateTime(quote.respondedAt)}
            </time>
          </>
        ) : null}
        {quote.partsOnly ? " · Solo repuestos (reingreso)" : ""}
      </p>
    </div>
  );
}
