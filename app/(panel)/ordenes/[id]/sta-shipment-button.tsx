"use client";

import { type ChangeEvent, useActionState, useState } from "react";

import { PencilIcon, TruckIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { todayInLima } from "@/lib/dates";
import { staShipmentSchema } from "@/lib/schemas/order";

import { registerStaShipmentAction } from "./actions";

/**
 * "Registrar envío" o "Corregir envío" a la marca (HU-18): STA de destino y
 * fecha de envío, ambos obligatorios. La orden sigue en ENVIADO_A_STA.
 */
export function StaShipmentButton({
  orderId,
  orderNumber,
  /** Día de ingreso (AAAA-MM-DD): el envío no puede ser anterior. */
  intakeDate,
  /** Envío ya registrado (para corregirlo); null si está por enviar. */
  current,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  intakeDate: string;
  current: { staName: string; sentAt: string } | null;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  const isCorrection = current !== null;

  return (
    <>
      <Button
        variant={isCorrection ? "secondary" : "primary"}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="self-start"
      >
        {isCorrection ? (
          <PencilIcon className="size-4" />
        ) : (
          <TruckIcon className="size-4" />
        )}
        {isCorrection ? "Corregir envío" : "Registrar envío"}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`${isCorrection ? "Corregir envío" : "Envío a la marca"} · ${orderNumber}`}
        description="El equipo sigue en “Enviado a la marca” hasta registrar la respuesta del servicio técnico autorizado."
      >
        <ShipmentForm
          orderId={orderId}
          intakeDate={intakeDate}
          current={current}
          onSuccess={() => {
            close();
            toast.success(
              isCorrection
                ? `Envío de la orden ${orderNumber} corregido.`
                : `Envío de la orden ${orderNumber} registrado.`,
            );
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function ShipmentForm({
  orderId,
  intakeDate,
  current,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  intakeDate: string;
  current: { staName: string; sentAt: string } | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({
    staName: current?.staName ?? "",
    staSentAt: current?.sentAt ?? "",
  });
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await registerStaShipmentAction(orderId, previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    staShipmentSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );

  function bind(field: "staName" | "staSentAt") {
    return {
      id: `sta-${field}`,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((existing) => ({
          ...existing,
          [field]: event.target.value,
        })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
    };
  }
  const fieldErrorShown = errorFor("staName") || errorFor("staSentAt");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input
        {...bind("staName")}
        label="Servicio técnico autorizado de destino"
        autoComplete="off"
        required
        maxLength={120}
      />
      <DateInput
        id="sta-staSentAt"
        name="staSentAt"
        label="Fecha de envío"
        value={values.staSentAt}
        onValueChange={(date) =>
          setValues((existing) => ({ ...existing, staSentAt: date }))
        }
        onBlur={() => touch("staSentAt")}
        error={errorFor("staSentAt")}
        disabled={isPending}
        min={intakeDate}
        max={todayInLima()}
        required
      />
      <p className="text-sm text-fg-muted">
        Queda en el historial con tu nombre, la fecha y la hora.
      </p>

      {state && !state.ok && !fieldErrorShown ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : "Guardar envío"}
        </Button>
      </div>
    </form>
  );
}
