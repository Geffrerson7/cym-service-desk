"use client";

import { type ChangeEvent, useActionState, useState } from "react";

import { PencilIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { orderEditSchema } from "@/lib/schemas/order";

import { editOrderAction } from "./actions";

type EditValues = {
  equipmentTypeId: string;
  brand: string;
  model: string;
  serialNumber: string;
  reportedFault: string;
};

/**
 * "Corregir datos": tipo de equipo, marca, modelo, N.° de serie y falla
 * reportada de una orden activa. El motivo es obligatorio y queda en el
 * historial con los valores anteriores y nuevos.
 */
export function EditOrderButton({
  orderId,
  orderNumber,
  initial,
  equipmentTypes,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  initial: EditValues;
  equipmentTypes: { id: string; name: string }[];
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
        Corregir datos
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Corregir datos · ${orderNumber}`}
        description="Los accesorios, el estado físico, las fotos y el cliente no se corrigen aquí."
      >
        <EditForm
          orderId={orderId}
          initial={initial}
          equipmentTypes={equipmentTypes}
          onSuccess={() => {
            close();
            toast.success(`Datos de la orden ${orderNumber} corregidos.`);
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function EditForm({
  orderId,
  initial,
  equipmentTypes,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  initial: EditValues;
  equipmentTypes: { id: string; name: string }[];
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({ ...initial, reason: "" });
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await editOrderAction(orderId, previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    orderEditSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const unchanged = (Object.keys(initial) as (keyof EditValues)[]).every(
    (field) => values[field].trim() === initial[field].trim(),
  );

  function bind(field: keyof typeof values) {
    return {
      id: `edit-${field}`,
      name: field,
      value: values[field],
      onChange: (
        event: ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
    };
  }

  const fieldErrorShown = Object.keys(values).some((field) => errorFor(field));

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select {...bind("equipmentTypeId")} label="Tipo de equipo" required>
          {equipmentTypes.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </Select>
        <Input {...bind("brand")} label="Marca (opcional)" maxLength={60} />
        <Input {...bind("model")} label="Modelo (opcional)" maxLength={60} />
        <Input
          {...bind("serialNumber")}
          label="N.° de serie (opcional)"
          maxLength={60}
        />
      </div>
      <Textarea
        {...bind("reportedFault")}
        label="Falla reportada"
        rows={3}
        maxLength={1000}
        required
      />
      <div className="flex flex-col gap-1.5">
        <Textarea
          {...bind("reason")}
          label="Motivo de la corrección"
          rows={2}
          maxLength={300}
          required
          aria-describedby="edit-reason-help"
          placeholder="Por ejemplo: se registró mal el número de serie."
        />
        <p id="edit-reason-help" className="text-sm text-fg-muted">
          Queda en el historial con tu nombre, la fecha y los valores anteriores
          y nuevos.
        </p>
      </div>

      {unchanged ? (
        <Alert variant="info">Cambia al menos un dato para guardar.</Alert>
      ) : null}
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
          {isPending ? "Guardando…" : "Guardar corrección"}
        </Button>
      </div>
    </form>
  );
}
