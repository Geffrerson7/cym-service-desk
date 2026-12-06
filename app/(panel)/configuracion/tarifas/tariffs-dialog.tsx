"use client";

import { type ChangeEvent, useActionState, useState } from "react";

import { PencilIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { sanitizeMoneyInput } from "@/lib/money";
import { type TariffsFormValues, tariffsSchema } from "@/lib/schemas/settings";

import { updateTariffsAction } from "./actions";

type Field = keyof TariffsFormValues;
const FIELDS: Field[] = [
  "minDiagnosisFee",
  "managementFee",
  "serviceWarrantyDays",
];

/** "Editar tarifas": los tres valores globales en un modal. */
export function EditTariffsButton({
  current,
  disabled = false,
}: {
  /** Valores vigentes como texto ("35.00", "60"). */
  current: TariffsFormValues;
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
        <PencilIcon className="size-4" />
        Editar tarifas
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Editar tarifas"
        description="Se aplican en todas las sucursales a los cobros que se calculen desde ahora."
      >
        <TariffsForm
          current={current}
          onSuccess={() => {
            close();
            toast.success("Tarifas actualizadas.");
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function TariffsForm({
  current,
  onSuccess,
  onCancel,
}: {
  current: TariffsFormValues;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(current);
  const [state, formAction, isPending] = useActionState<
    ActionResult<{ changed: boolean }> | null,
    FormData
  >(async (previous, formData) => {
    const result = await updateTariffsAction(previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    tariffsSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const unchanged = FIELDS.every(
    (field) => values[field].trim() === current[field],
  );

  function bind(field: Field) {
    return {
      id: `tariffs-${field}`,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((previous) => ({
          ...previous,
          // Montos: números con hasta 2 decimales; días: solo dígitos.
          [field]:
            field === "serviceWarrantyDays"
              ? event.target.value.replace(/\D/g, "")
              : sanitizeMoneyInput(event.target.value),
        })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
      required: true,
      autoComplete: "off",
    };
  }
  const fieldErrorShown = FIELDS.some((field) => errorFor(field));

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input
        {...bind("minDiagnosisFee")}
        label="Tarifa mínima de diagnóstico (S/)"
        inputMode="decimal"
        maxLength={12}
      />
      <Input
        {...bind("managementFee")}
        label="Monto de gestión de garantía (S/)"
        inputMode="decimal"
        maxLength={12}
      />
      <Input
        {...bind("serviceWarrantyDays")}
        label="Días de garantía de servicio"
        inputMode="numeric"
        maxLength={5}
      />
      {state && !state.ok && !fieldErrorShown ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!isValid || unchanged}
          pending={isPending}
        >
          {isPending ? "Guardando…" : "Guardar tarifas"}
        </Button>
      </div>
    </form>
  );
}
