"use client";

import { useActionState, useState } from "react";

import { CheckIcon, XIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Radio } from "@/components/ui/radio";
import type { ActionResult } from "@/lib/action-result";
import { formatPEN } from "@/lib/money";
import { quoteTotalWithChoices } from "@/lib/quote";
import type { PublicQuote } from "@/services/tracking";

import { respondToQuoteAction } from "./actions";

type Decision = "APPROVE" | "REJECT";
type Result = ActionResult<{ response: "APPROVED" | "REJECTED" }>;

const RESPONSE_TITLES = {
  PENDING: "Tu cotización",
  APPROVED: "Cotización aprobada",
  REJECTED: "Cotización rechazada",
} as const;

/**
 * Cotización en la consulta del cliente (HU-27): servicios, repuestos con sus
 * opciones (la recomendada señalada) y el total. Si está pendiente, el
 * cliente elige una opción por repuesto y la aprueba o la rechaza una sola vez.
 */
export function QuoteResponse({
  token,
  quote,
}: {
  token: string;
  quote: PublicQuote;
}) {
  // Opción elegida por línea (solo repuestos con varias opciones).
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<Decision | null>(null);
  const [state, formAction, isPending] = useActionState<
    Result | null,
    FormData
  >(async (previous, formData) => {
    const result = await respondToQuoteAction(token, previous, formData);
    if (result.ok) setConfirming(null);
    return result;
  }, null);

  const multiOption = quote.items.filter((item) => item.options.length > 1);
  const chosenIds = new Set(Object.values(choices));
  const allChosen = multiOption.every((item) => choices[item.id]);
  const answered = quote.response !== "PENDING";
  const liveTotal = quoteTotalWithChoices(quote.items, chosenIds);
  const total = answered
    ? (quote.approvedTotalCents ?? quote.totalCents)
    : liveTotal;

  return (
    <section
      aria-labelledby="quote-title"
      className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="quote-title" className="text-lg font-semibold text-fg">
          {RESPONSE_TITLES[quote.response]}
        </h2>
        {answered && quote.respondedOn ? (
          <p className="text-sm text-fg-muted">
            Respondiste el {quote.respondedOn}.{" "}
            {quote.response === "APPROVED"
              ? "Ya estamos trabajando en tu equipo."
              : "Tu equipo quedará listo para recojo sin la reparación."}
          </p>
        ) : quote.canRespond && multiOption.length > 0 ? (
          <p className="text-sm text-fg-muted">
            Elige una opción en cada repuesto. Te recomendamos la marcada como
            “Recomendada”.
          </p>
        ) : null}
      </div>

      <ol className="flex flex-col divide-y divide-line">
        {quote.items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 py-3 first:pt-0">
            {item.options.length === 1 ? (
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-fg">
                  {item.description}
                  {item.options[0]?.description ? (
                    <span className="text-fg-muted">
                      {" "}
                      · {item.options[0].description}
                    </span>
                  ) : null}
                </p>
                <p className="shrink-0 font-mono text-fg">
                  {formatPEN(item.options[0]?.priceCents ?? 0)}
                </p>
              </div>
            ) : (
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-fg">{item.description}</legend>
                {item.options.map((option) => {
                  const label = (
                    <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="flex flex-wrap items-center gap-2">
                        {option.description ?? "Opción"}
                        {option.isRecommended ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-fg">
                            Recomendada
                          </span>
                        ) : null}
                        {answered && option.isSelected ? (
                          <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-fg">
                            Elegida
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono">
                        {formatPEN(option.priceCents)}
                      </span>
                    </span>
                  );
                  return quote.canRespond ? (
                    <Radio
                      key={option.id}
                      name={`choice-${item.id}`}
                      value={option.id}
                      checked={choices[item.id] === option.id}
                      disabled={isPending}
                      onChange={() =>
                        setChoices((previous) => ({
                          ...previous,
                          [item.id]: option.id,
                        }))
                      }
                      className="w-full"
                    >
                      {label}
                    </Radio>
                  ) : (
                    <p
                      key={option.id}
                      className="flex min-h-11 items-center text-sm text-fg"
                    >
                      {label}
                    </p>
                  );
                })}
              </fieldset>
            )}
          </li>
        ))}
      </ol>

      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
        <p className="text-sm text-fg-muted">
          {quote.response === "APPROVED"
            ? "Total aprobado"
            : multiOption.length > 0 && !answered && !allChosen
              ? "Total con las opciones recomendadas"
              : "Total"}
        </p>
        <p
          className="font-mono text-xl font-semibold text-fg"
          aria-live="polite"
        >
          {formatPEN(total)}
        </p>
      </div>

      {quote.readOnlyNote ? (
        <Alert variant="info">{quote.readOnlyNote}</Alert>
      ) : null}

      {state && !state.ok && !confirming ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      {quote.canRespond ? (
        <div className="flex flex-col gap-3">
          <Button
            disabled={!allChosen || isPending}
            onClick={() => setConfirming("APPROVE")}
            className="w-full"
          >
            <CheckIcon className="size-4" />
            Aprobar cotización
          </Button>
          <Button
            variant="secondary"
            disabled={isPending}
            onClick={() => setConfirming("REJECT")}
            className="w-full"
          >
            <XIcon className="size-4" />
            Rechazar cotización
          </Button>
          {!allChosen ? (
            <p className="text-center text-sm text-fg-muted">
              Para aprobar, elige una opción en cada repuesto.
            </p>
          ) : null}
        </div>
      ) : null}

      <Dialog
        open={confirming !== null}
        onClose={() => {
          if (!isPending) setConfirming(null);
        }}
        title={
          confirming === "APPROVE"
            ? "¿Aprobar la cotización?"
            : "¿Rechazar la cotización?"
        }
      >
        <form action={formAction} className="flex flex-col gap-5">
          <input type="hidden" name="decision" value={confirming ?? ""} />
          {confirming === "APPROVE"
            ? [...chosenIds].map((id) => (
                <input key={id} type="hidden" name="selection" value={id} />
              ))
            : null}
          <p className="text-fg">
            {confirming === "APPROVE"
              ? `Aprobarás la reparación por ${formatPEN(liveTotal)}. Empezaremos a trabajar en tu equipo.`
              : "Tu equipo no se reparará y quedará listo para recojo. La tienda te indicará el monto del diagnóstico."}
          </p>
          <p className="text-sm text-fg-muted">
            Después no podrás cambiar tu respuesta.
          </p>
          {state && !state.ok ? (
            <Alert variant="error">{state.error}</Alert>
          ) : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              disabled={isPending}
              onClick={() => setConfirming(null)}
            >
              Volver
            </Button>
            <Button
              type="submit"
              variant={confirming === "REJECT" ? "danger" : "primary"}
              pending={isPending}
            >
              {isPending
                ? "Enviando…"
                : confirming === "APPROVE"
                  ? "Sí, aprobar"
                  : "Sí, rechazar"}
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
