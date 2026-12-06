"use client";

import { useActionState, useState } from "react";

import { CheckIcon, XIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/action-result";
import { formatPEN } from "@/lib/money";
import type { PublicBrandQuote } from "@/services/tracking";

import { respondToStaQuoteAction } from "./actions";

type Decision = "APPROVE" | "REJECT";
type Result = ActionResult<{ response: "APPROVED" | "REJECTED" }>;

const RESPONSE_TITLES = {
  PENDING: "Cotización de la marca",
  APPROVED: "Cotización de la marca aprobada",
  REJECTED: "Cotización de la marca rechazada",
} as const;

/**
 * Cotización externa de la marca en la consulta del cliente (HU-28): la
 * reparación de la marca más la gestión de garantía. Si está pendiente, el
 * cliente la aprueba o la rechaza una sola vez; ya respondida, muestra el
 * monto a pagar al recoger el equipo (criterio 4).
 */
export function BrandQuoteResponse({
  token,
  quote,
}: {
  token: string;
  quote: PublicBrandQuote;
}) {
  const [confirming, setConfirming] = useState<Decision | null>(null);
  const [state, formAction, isPending] = useActionState<
    Result | null,
    FormData
  >(async (previous, formData) => {
    const result = await respondToStaQuoteAction(token, previous, formData);
    if (result.ok) setConfirming(null);
    return result;
  }, null);

  const pending = quote.response === "PENDING";
  const amountDue =
    quote.response === "REJECTED"
      ? quote.rejectTotalCents
      : quote.approveTotalCents;

  return (
    <section
      aria-labelledby="brand-quote-title"
      className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="brand-quote-title" className="text-lg font-semibold text-fg">
          {RESPONSE_TITLES[quote.response]}
        </h2>
        <p className="text-sm text-fg-muted">
          {pending
            ? "El servicio técnico autorizado de la marca revisó tu equipo y cotizó la reparación, porque la falla no la cubre la garantía."
            : quote.respondedOn
              ? `Respondiste el ${quote.respondedOn}. ${
                  quote.response === "APPROVED"
                    ? "La marca reparará tu equipo."
                    : "Tu equipo volverá sin la reparación de la marca."
                }`
              : null}
        </p>
      </div>

      <dl className="flex flex-col divide-y divide-line">
        <AmountRow
          label="Reparación de la marca"
          cents={quote.repairCents}
          struck={quote.response === "REJECTED"}
        />
        <AmountRow label="Gestión de garantía" cents={quote.managementCents} />
      </dl>

      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
        <p className="text-sm text-fg-muted">
          {pending ? "Total si apruebas" : "Monto a pagar al recoger"}
        </p>
        <p className="font-mono text-xl font-semibold text-fg">
          {formatPEN(amountDue)}
        </p>
      </div>

      {pending ? (
        <p className="text-sm text-fg-muted">
          Si la rechazas, pagas solo la gestión de garantía:{" "}
          <span className="font-mono text-fg">
            {formatPEN(quote.rejectTotalCents)}
          </span>
          .
        </p>
      ) : null}

      {quote.readOnlyNote ? (
        <Alert variant="info">{quote.readOnlyNote}</Alert>
      ) : null}

      {state && !state.ok && !confirming ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      {quote.canRespond ? (
        <div className="flex flex-col gap-3">
          <Button
            disabled={isPending}
            onClick={() => setConfirming("APPROVE")}
            className="w-full"
          >
            <CheckIcon className="size-4" />
            Aprobar reparación
          </Button>
          <Button
            variant="secondary"
            disabled={isPending}
            onClick={() => setConfirming("REJECT")}
            className="w-full"
          >
            <XIcon className="size-4" />
            Rechazar reparación
          </Button>
        </div>
      ) : null}

      <Dialog
        open={confirming !== null}
        onClose={() => {
          if (!isPending) setConfirming(null);
        }}
        title={
          confirming === "APPROVE"
            ? "¿Aprobar la reparación de la marca?"
            : "¿Rechazar la reparación de la marca?"
        }
      >
        <form action={formAction} className="flex flex-col gap-5">
          <input type="hidden" name="decision" value={confirming ?? ""} />
          <p className="text-fg">
            {confirming === "APPROVE"
              ? `La marca reparará tu equipo. Pagarás ${formatPEN(quote.approveTotalCents)} al recogerlo (reparación de la marca más la gestión de garantía).`
              : `Tu equipo volverá sin la reparación de la marca. Pagarás solo la gestión de garantía: ${formatPEN(quote.rejectTotalCents)}.`}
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

function AmountRow({
  label,
  cents,
  struck = false,
}: {
  label: string;
  cents: number;
  /** Rechazada: la reparación se muestra tachada porque no se cobra. */
  struck?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3 first:pt-0">
      <dt className="text-fg">
        {label}
        {struck ? <span className="sr-only"> (no se cobra)</span> : null}
      </dt>
      <dd
        className={
          struck
            ? "shrink-0 font-mono text-fg-muted line-through"
            : "shrink-0 font-mono text-fg"
        }
      >
        {formatPEN(cents)}
      </dd>
    </div>
  );
}
