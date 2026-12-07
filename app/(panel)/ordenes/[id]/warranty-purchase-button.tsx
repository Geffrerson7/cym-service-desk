"use client";

import { type ChangeEvent, useActionState, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/date-input";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { todayInLima } from "@/lib/dates";
import { warrantyPurchaseSchema } from "@/lib/schemas/order";

import { registerWarrantyPurchaseAction } from "./actions";

/**
 * "Registrar datos de compra" (HU-16) para una orden de garantía que ingresó
 * sin ellos. Al guardar se calcula la vigencia y la orden avanza.
 */
export function WarrantyPurchaseButton({
  orderId,
  orderNumber,
  /** Día de ingreso (AAAA-MM-DD): la compra no puede ser posterior. */
  intakeDate,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  intakeDate: string;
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
        Registrar datos de compra
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Datos de compra · ${orderNumber}`}
        description="Se calcula la vigencia desde la fecha de compra y con la fecha de ingreso de la orden."
      >
        <PurchaseForm
          orderId={orderId}
          intakeDate={intakeDate}
          onSuccess={() => {
            close();
            toast.success(
              `Datos de compra de la orden ${orderNumber} guardados.`,
            );
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function PurchaseForm({
  orderId,
  intakeDate,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  intakeDate: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({
    purchaseReceipt: "",
    purchaseDate: "",
    warrantyMonths: "",
    warrantyException: false,
  });
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await registerWarrantyPurchaseAction(
      orderId,
      previous,
      formData,
    );
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    warrantyPurchaseSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );

  function bind(field: "purchaseReceipt" | "purchaseDate" | "warrantyMonths") {
    return {
      id: `wp-${field}`,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
    };
  }
  const fieldErrorShown = (
    ["purchaseReceipt", "purchaseDate", "warrantyMonths"] as const
  ).some((field) => errorFor(field));
  // La compra no puede ser posterior al ingreso ni a hoy.
  const maxDate = intakeDate < todayInLima() ? intakeDate : todayInLima();

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input
        {...bind("purchaseReceipt")}
        label="N.° de comprobante (boleta o factura)"
        autoComplete="off"
        required
        maxLength={30}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <DateInput
          id="wp-purchaseDate"
          name="purchaseDate"
          label="Fecha de compra"
          value={values.purchaseDate}
          onValueChange={(date) =>
            setValues((current) => ({ ...current, purchaseDate: date }))
          }
          onBlur={() => touch("purchaseDate")}
          error={errorFor("purchaseDate")}
          disabled={isPending}
          max={maxDate}
          required
        />
        <Input
          {...bind("warrantyMonths")}
          label="Plazo de garantía (meses)"
          inputMode="numeric"
          autoComplete="off"
          required
          maxLength={3}
        />
      </div>
      <Checkbox
        name="warrantyException"
        checked={values.warrantyException}
        onChange={(event) =>
          setValues((current) => ({
            ...current,
            warrantyException: event.target.checked,
          }))
        }
        disabled={isPending}
      >
        Excepción aprobada por la marca (si la garantía venció)
      </Checkbox>
      <p className="text-sm text-fg-muted">
        Si está vigente, pasa a Evaluación de garantía; si venció, pasa a
        servicio técnico (En diagnóstico), salvo excepción de la marca.
      </p>

      {state && !state.ok && !fieldErrorShown ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : "Guardar y evaluar"}
        </Button>
      </div>
    </form>
  );
}
