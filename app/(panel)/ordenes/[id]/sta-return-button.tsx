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
import { STA_RETURN_RESOLUTIONS, staReturnSchema } from "@/lib/schemas/order";

import { registerStaReturnAction } from "./actions";

/**
 * "Registrar respuesta de la marca" (HU-19): la resolución del servicio
 * técnico autorizado y la fecha en que regresó el equipo. Con cualquiera de
 * las dos respuestas la orden pasa a "Listo para entrega (garantía)".
 */
export function StaReturnButton({
  orderId,
  orderNumber,
  /** Día de envío a la marca (AAAA-MM-DD): el retorno no puede ser anterior. */
  sentAt,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  sentAt: string;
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
        description="Registra lo que respondió el servicio técnico autorizado cuando el equipo regresó a la tienda."
      >
        <ReturnForm
          orderId={orderId}
          sentAt={sentAt}
          onSuccess={() => {
            close();
            toast.success(
              `Respuesta de la marca registrada. La orden ${orderNumber} está lista para entrega.`,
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
  onSuccess,
  onCancel,
}: {
  orderId: string;
  sentAt: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({ resolution: "", returnedAt: "" });
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await registerStaReturnAction(orderId, previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    staReturnSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const resolutionError = errorFor("resolution");
  const returnedAtError = errorFor("returnedAt");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <fieldset
        className="flex flex-col gap-1"
        aria-describedby={resolutionError ? "sta-resolution-error" : undefined}
      >
        <legend className="mb-1 text-sm font-medium text-fg">
          ¿Qué respondió la marca?
        </legend>
        {STA_RETURN_RESOLUTIONS.map((resolution) => (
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

      <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        La orden pasa a
        <OrderStatusBadge status="LISTO_ENTREGA_GARANTIA" />
      </p>

      {state && !state.ok && !resolutionError && !returnedAtError ? (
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
