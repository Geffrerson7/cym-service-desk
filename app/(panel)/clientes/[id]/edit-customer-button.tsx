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
import { customerContactSchema } from "@/lib/schemas/customer";

import { updateCustomerContactAction } from "./actions";

type EditableCustomer = {
  id: string;
  name: string;
  documentType: "DNI" | "RUC";
  documentNumber: string;
  whatsapp: string;
  email: string | null;
};

/** "Editar": WhatsApp y correo del cliente en un modal (HU-23). */
export function EditCustomerButton({
  customer,
  disabled = false,
}: {
  customer: EditableCustomer;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <PencilIcon className="size-4" />
        Editar<span className="sr-only"> contacto de {customer.name}</span>
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Editar contacto"
        description={customer.name}
      >
        <EditCustomerForm
          customer={customer}
          onSuccess={() => {
            close();
            toast.success("Datos de contacto actualizados.");
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function EditCustomerForm({
  customer,
  onSuccess,
  onCancel,
}: {
  customer: EditableCustomer;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await updateCustomerContactAction(
      customer.id,
      previous,
      formData,
    );
    if (result.ok) onSuccess();
    return result;
  }, null);
  const [values, setValues] = useState({
    whatsapp: customer.whatsapp,
    email: customer.email ?? "",
  });
  const { isValid, errorFor, touch } = useFormValidation(
    customerContactSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  // Compara los valores ya normalizados (sin espacios ni +51, correo en minúsculas).
  const parsed = customerContactSchema.safeParse(values);
  const unchanged =
    parsed.success &&
    parsed.data.whatsapp === customer.whatsapp &&
    parsed.data.email === customer.email;

  function bind(field: keyof typeof values) {
    return {
      id: `customer-${field}`,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
    };
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1.5">
        <Input
          id="customer-document"
          label={customer.documentType}
          value={customer.documentNumber}
          readOnly
          aria-describedby="customer-document-help"
          className="font-mono read-only:bg-muted"
        />
        <p id="customer-document-help" className="text-sm text-fg-muted">
          El {customer.documentType} identifica al cliente y no se puede
          cambiar.
        </p>
      </div>
      <Input
        {...bind("whatsapp")}
        label="WhatsApp / celular"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        required
      />
      <Input
        {...bind("email")}
        label="Correo (opcional)"
        type="email"
        inputMode="email"
        autoComplete="off"
        maxLength={120}
      />
      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!isValid || unchanged}
          pending={isPending}
        >
          {isPending ? "Guardando…" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
