"use client";

import { useActionState, useState } from "react";

import { PencilIcon, PlusIcon } from "@/components/icons/action-icons";
import { ConfirmActionButton } from "@/components/panel/confirm-action-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { sanitizeMoneyInput } from "@/lib/money";
import { discardWorkSchema } from "@/lib/schemas/settlement";

import { removeDiscardWorkAction, saveDiscardWorkAction } from "./actions";

/**
 * Trabajo de descarte (HU-31, criterio 3): el administrador de la sucursal o
 * el ADMIN_GENERAL lo registra, corrige o quita en una orden sin solución o
 * con la cotización rechazada, mientras no se entregue. Es una sola línea con
 * precio mayor a S/ 0.
 */
export function DiscardWorkButtons({
  orderId,
  orderNumber,
  current,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  /** Trabajo de descarte registrado, para corregirlo; null si no hay. */
  current: { description: string; price: string } | null;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <div className="flex flex-wrap gap-3">
      <Button
        variant={current ? "secondary" : "primary"}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {current ? (
          <PencilIcon className="size-4" />
        ) : (
          <PlusIcon className="size-4" />
        )}
        {current
          ? "Corregir trabajo de descarte"
          : "Registrar trabajo de descarte"}
      </Button>
      {current ? (
        <ConfirmActionButton
          action={removeDiscardWorkAction.bind(null, orderId)}
          triggerLabel="Quitar trabajo de descarte"
          triggerVariant="danger-outline"
          title="¿Quitar el trabajo de descarte?"
          description="Si no hubo trabajo de descarte, se cobra la tarifa mínima de diagnóstico. El cambio queda en el historial."
          confirmLabel="Sí, quitar"
          confirmVariant="danger"
          successMessage={`Se quitó el trabajo de descarte de la orden ${orderNumber}.`}
          disabled={disabled}
        />
      ) : null}
      <Dialog
        open={open}
        onClose={close}
        title={`Trabajo de descarte · ${orderNumber}`}
        description="El trabajo que hizo el técnico para descartar la falla. Si lo registras, se cobra solo ese trabajo y el diagnóstico queda en S/ 0."
      >
        <DiscardWorkForm
          orderId={orderId}
          current={current}
          onCancel={close}
          onSuccess={() => {
            close();
            toast.success(
              current
                ? `Trabajo de descarte de la orden ${orderNumber} corregido.`
                : `Trabajo de descarte de la orden ${orderNumber} registrado.`,
            );
          }}
        />
      </Dialog>
    </div>
  );
}

function DiscardWorkForm({
  orderId,
  current,
  onCancel,
  onSuccess,
}: {
  orderId: string;
  current: { description: string; price: string } | null;
  onCancel: () => void;
  onSuccess: () => void;
}) {
  const [values, setValues] = useState(
    current ?? { description: "", price: "" },
  );
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await saveDiscardWorkAction(orderId, previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    discardWorkSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const descriptionError = errorFor("description");
  const priceError = errorFor("price");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input
        id="discard-description"
        name="description"
        label="Trabajo realizado para descartar la falla"
        maxLength={200}
        required
        autoComplete="off"
        value={values.description}
        onChange={(event) =>
          setValues((previous) => ({
            ...previous,
            description: event.target.value,
          }))
        }
        onBlur={() => touch("description")}
        error={descriptionError}
        disabled={isPending}
      />
      <Input
        id="discard-price"
        name="price"
        label="Precio (S/)"
        inputMode="decimal"
        maxLength={12}
        required
        autoComplete="off"
        value={values.price}
        onChange={(event) =>
          setValues((previous) => ({
            ...previous,
            price: sanitizeMoneyInput(event.target.value),
          }))
        }
        onBlur={() => touch("price")}
        error={priceError}
        disabled={isPending}
      />

      {state && !state.ok && !descriptionError && !priceError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}
