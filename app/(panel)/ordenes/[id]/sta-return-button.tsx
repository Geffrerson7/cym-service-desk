"use client";

import { useActionState, useState } from "react";

import { InboxIcon } from "@/components/icons/action-icons";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Radio } from "@/components/ui/radio";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { sanitizeMoneyInput } from "@/lib/money";
import { todayInLima } from "@/lib/dates";
import {
  CREDIT_NOTE_TYPE_LABELS,
  STA_RESOLUTION_LABELS,
} from "@/lib/order-labels";
import {
  STA_RESPONSE_OPTIONS,
  staCreditNoteSchema,
  staExternalQuoteSchema,
  staReturnSchema,
  staUserFaultSchema,
} from "@/lib/schemas/order";

import {
  registerStaCreditNoteAction,
  registerStaExternalQuoteAction,
  registerStaReturnAction,
} from "./actions";

/** Qué se registró: define el mensaje de éxito. */
type Outcome = "RETURNED" | "QUOTED" | "CREDIT_NOTE";

const CREDIT_NOTE_TYPES = ["PRODUCT_EXCHANGE", "CREDIT_BALANCE"] as const;

/**
 * "Registrar respuesta de la marca": la resolución del servicio técnico
 * autorizado. Con "Garantía aprobada" o "Falla de usuario" se pide la fecha en
 * que regresó el equipo y la orden pasa a "Listo para entrega (garantía)"
 * (HU-19); con "Cotización externa" se pide su monto y la orden queda
 * esperando la respuesta del cliente (HU-28). Con "Falla de usuario" y
 * "Cotización externa" también se pide la gestión que cobra el STA, porque no
 * todos tienen la misma tarifa. Con "Nota de crédito" se indica si es canje
 * (con el producto) o saldo a favor (con el monto) y la orden se cierra en
 * CERRADO_NOTA_CREDITO (HU-29).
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
          onSuccess={(outcome) => {
            close();
            toast.success(
              outcome === "QUOTED"
                ? `Cotización de la marca registrada. La orden ${orderNumber} espera la respuesta del cliente.`
                : outcome === "CREDIT_NOTE"
                  ? `Nota de crédito registrada. La orden ${orderNumber} quedó cerrada.`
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
  onSuccess: (outcome: Outcome) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({
    resolution: "",
    returnedAt: "",
    amount: "",
    managementFee: suggestedManagementFee,
    creditNoteType: "",
    product: "",
    balance: "",
  });
  const quoted = values.resolution === "EXTERNAL_QUOTE";
  const userFault = values.resolution === "USER_FAULT";
  const creditNote = values.resolution === "CREDIT_NOTE";
  const chargesManagement = quoted || userFault;
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const resolution = formData.get("resolution");
    if (resolution === "EXTERNAL_QUOTE") {
      const result = await registerStaExternalQuoteAction(
        orderId,
        previous,
        formData,
      );
      if (result.ok) onSuccess("QUOTED");
      return result;
    }
    if (resolution === "CREDIT_NOTE") {
      const result = await registerStaCreditNoteAction(
        orderId,
        previous,
        formData,
      );
      if (result.ok) onSuccess("CREDIT_NOTE");
      return result;
    }
    const result = await registerStaReturnAction(orderId, previous, formData);
    if (result.ok) onSuccess("RETURNED");
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    quoted
      ? staExternalQuoteSchema
      : creditNote
        ? staCreditNoteSchema
        : userFault
          ? staUserFaultSchema
          : staReturnSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const resolutionError = errorFor("resolution");
  const returnedAtError =
    quoted || creditNote ? undefined : errorFor("returnedAt");
  const amountError = quoted ? errorFor("amount") : undefined;
  const managementError = chargesManagement
    ? errorFor("managementFee")
    : undefined;
  const creditNoteTypeError = creditNote
    ? errorFor("creditNoteType")
    : undefined;
  const exchange = creditNote && values.creditNoteType === "PRODUCT_EXCHANGE";
  const balance = creditNote && values.creditNoteType === "CREDIT_BALANCE";
  const productError = exchange ? errorFor("product") : undefined;
  const balanceError = balance ? errorFor("balance") : undefined;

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
                amount: sanitizeMoneyInput(event.target.value),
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
      ) : creditNote ? (
        <>
          <fieldset
            className="flex flex-col gap-1"
            aria-describedby={
              creditNoteTypeError ? "sta-creditNoteType-error" : undefined
            }
          >
            <legend className="mb-1 text-sm font-medium text-fg">
              ¿Cómo se aplica la nota de crédito?
            </legend>
            {CREDIT_NOTE_TYPES.map((type) => (
              <Radio
                key={type}
                name="creditNoteType"
                value={type}
                checked={values.creditNoteType === type}
                onChange={() => {
                  setValues((current) => ({
                    ...current,
                    creditNoteType: type,
                  }));
                  touch("creditNoteType");
                }}
                disabled={isPending}
              >
                {CREDIT_NOTE_TYPE_LABELS[type]}
              </Radio>
            ))}
            {creditNoteTypeError ? (
              <p id="sta-creditNoteType-error" className="text-sm text-danger">
                {creditNoteTypeError}
              </p>
            ) : null}
          </fieldset>
          {exchange ? (
            <Textarea
              id="sta-product"
              name="product"
              label="Producto equivalente que recibe el cliente"
              maxLength={200}
              required
              value={values.product}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  product: event.target.value,
                }))
              }
              onBlur={() => touch("product")}
              error={productError}
              disabled={isPending}
            />
          ) : null}
          {balance ? (
            <Input
              id="sta-balance"
              name="balance"
              label="Saldo a favor del cliente (S/)"
              inputMode="decimal"
              maxLength={12}
              required
              autoComplete="off"
              value={values.balance}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  balance: sanitizeMoneyInput(event.target.value),
                }))
              }
              onBlur={() => touch("balance")}
              error={balanceError}
              disabled={isPending}
            />
          ) : null}
          <Alert variant="info">
            La orden se cerrará: ya no admitirá cambios de estado ni
            transferencias, y no se puede deshacer.
          </Alert>
        </>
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
                managementFee: sanitizeMoneyInput(event.target.value),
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
          status={
            quoted
              ? "ESPERANDO_APROB_STA"
              : creditNote
                ? "CERRADO_NOTA_CREDITO"
                : "LISTO_ENTREGA_GARANTIA"
          }
        />
      </p>

      {state &&
      !state.ok &&
      !resolutionError &&
      !returnedAtError &&
      !amountError &&
      !managementError &&
      !creditNoteTypeError &&
      !productError &&
      !balanceError ? (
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
