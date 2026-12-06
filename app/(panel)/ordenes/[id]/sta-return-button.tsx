"use client";

import { useActionState, useState } from "react";

import { InboxIcon } from "@/components/icons/action-icons";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Radio } from "@/components/ui/radio";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { todayInLima } from "@/lib/dates";
import { STA_RESOLUTION_LABELS } from "@/lib/order-labels";
import {
  STA_RESPONSE_OPTIONS,
  staExternalQuoteSchema,
  staReturnSchema,
  staUserFaultSchema,
} from "@/lib/schemas/order";

import {
  registerStaExternalQuoteAction,
  registerStaReturnAction,
} from "./actions";

/**
 * "Registrar respuesta de la marca": la resolución del servicio técnico
 * autorizado. Con "Garantía aprobada" o "Falla de usuario" se pide la fecha en
 * que regresó el equipo y la orden pasa a "Listo para entrega (garantía)"
 * (HU-19); con "Cotización externa" se pide su monto y la orden queda
 * esperando la respuesta del cliente (HU-28). Con "Falla de usuario" y
 * "Cotización externa" también se pide la gestión que cobra el STA, porque no
 * todos tienen la misma tarifa.
 */
export function StaReturnButton({
  orderId,
  orderNumber,
  /** Día de envío a la marca (AAAA-MM-DD): el retorno no puede ser anterior. */
  sentAt,
  /** Gestión con la que se precarga el campo, en soles ("50.00"). */
  suggestedManagementFee,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  sentAt: string;
  suggestedManagementFee: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <>
      <Button
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="self-start"
      >
        <InboxIcon className="size-4" />
        Registrar respuesta de la marca
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Respuesta de la marca · ${orderNumber}`}
        description="Registra lo que respondió el servicio técnico autorizado de la marca."
      >
        <ReturnForm
          orderId={orderId}
          sentAt={sentAt}
          suggestedManagementFee={suggestedManagementFee}
          onSuccess={(quoted) => {
            close();
            toast.success(
              quoted
                ? `Cotización de la marca registrada. La orden ${orderNumber} espera la respuesta del cliente.`
                : `Respuesta de la marca registrada. La orden ${orderNumber} está lista para entrega.`,
            );
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function ReturnForm({
  orderId,
  sentAt,
  suggestedManagementFee,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  sentAt: string;
  suggestedManagementFee: string;
  /** `quoted`: se registró una cotización externa (HU-28). */
  onSuccess: (quoted: boolean) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({
    resolution: "",
    returnedAt: "",
    amount: "",
    managementFee: suggestedManagementFee,
  });
  const quoted = values.resolution === "EXTERNAL_QUOTE";
  const userFault = values.resolution === "USER_FAULT";
  const chargesManagement = quoted || userFault;
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const isQuote = formData.get("resolution") === "EXTERNAL_QUOTE";
    const result = isQuote
      ? await registerStaExternalQuoteAction(orderId, previous, formData)
      : await registerStaReturnAction(orderId, previous, formData);
    if (result.ok) onSuccess(isQuote);
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    quoted
      ? staExternalQuoteSchema
      : userFault
        ? staUserFaultSchema
        : staReturnSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const resolutionError = errorFor("resolution");
  const returnedAtError = quoted ? undefined : errorFor("returnedAt");
  const amountError = quoted ? errorFor("amount") : undefined;
  const managementError = chargesManagement
    ? errorFor("managementFee")
    : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <fieldset
        className="flex flex-col gap-1"
        aria-describedby={resolutionError ? "sta-resolution-error" : undefined}
      >
        <legend className="mb-1 text-sm font-medium text-fg">
          ¿Qué respondió la marca?
        </legend>
        {STA_RESPONSE_OPTIONS.map((resolution) => (
          <Radio
            key={resolution}
            name="resolution"
            value={resolution}
            checked={values.resolution === resolution}
            onChange={() => {
              setValues((current) => ({ ...current, resolution }));
              touch("resolution");
            }}
            disabled={isPending}
          >
            {STA_RESOLUTION_LABELS[resolution]}
          </Radio>
        ))}
        {resolutionError ? (
          <p id="sta-resolution-error" className="text-sm text-danger">
            {resolutionError}
          </p>
        ) : null}
      </fieldset>

      {quoted ? (
        <div className="flex flex-col gap-1.5">
          <Input
            id="sta-amount"
            name="amount"
            label="Monto de la reparación de la marca (S/)"
            inputMode="decimal"
            maxLength={12}
            required
            autoComplete="off"
            aria-describedby="sta-amount-help"
            value={values.amount}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                amount: event.target.value,
              }))
            }
            onBlur={() => touch("amount")}
            error={amountError}
            disabled={isPending}
          />
          <p id="sta-amount-help" className="text-sm text-fg-muted">
            El cliente verá este monto más la gestión de garantía y lo aprobará
            o rechazará desde su consulta.
          </p>
        </div>
      ) : (
        <Input
          id="sta-returnedAt"
          name="returnedAt"
          label="Fecha de retorno"
          type="date"
          min={sentAt}
          max={todayInLima()}
          required
          value={values.returnedAt}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              returnedAt: event.target.value,
            }))
          }
          onBlur={() => touch("returnedAt")}
          error={returnedAtError}
          disabled={isPending}
        />
      )}

      {chargesManagement ? (
        <div className="flex flex-col gap-1.5">
          <Input
            id="sta-managementFee"
            name="managementFee"
            label="Monto de gestión de garantía (S/)"
            inputMode="decimal"
            maxLength={12}
            required
            autoComplete="off"
            aria-describedby="sta-managementFee-help"
            value={values.managementFee}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                managementFee: event.target.value,
              }))
            }
            onBlur={() => touch("managementFee")}
            error={managementError}
            disabled={isPending}
          />
          <p id="sta-managementFee-help" className="text-sm text-fg-muted">
            {quoted
              ? "La tarifa de gestión de este servicio técnico. El cliente la paga apruebe o rechace la reparación. S/ 0 la exonera."
              : "La tarifa de gestión de este servicio técnico. Es lo que paga el cliente al recoger el equipo. S/ 0 la exonera."}
          </p>
        </div>
      ) : null}

      <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        La orden pasa a
        <OrderStatusBadge
          status={quoted ? "ESPERANDO_APROB_STA" : "LISTO_ENTREGA_GARANTIA"}
        />
      </p>

      {state &&
      !state.ok &&
      !resolutionError &&
      !returnedAtError &&
      !amountError &&
      !managementError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : "Guardar respuesta"}
        </Button>
      </div>
    </form>
  );
}
