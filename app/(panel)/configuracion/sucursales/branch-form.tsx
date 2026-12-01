"use client";

import Link from "next/link";
import { type ChangeEvent, useActionState, useState } from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";

type BranchValues = {
  name: string;
  prefix: string;
  address: string;
  whatsapp: string;
  openingHours: string;
};

type BranchFormProps = {
  action: (
    previous: ActionResult<null> | null,
    formData: FormData,
  ) => Promise<ActionResult<null>>;
  initialValues?: BranchValues;
  /** false cuando la sucursal ya tiene órdenes (el prefijo queda fijo). */
  canEditPrefix?: boolean;
  /** Cuenta demo: el formulario se ve, pero no se puede enviar. */
  readOnly?: boolean;
  submitLabel: string;
};

const EMPTY: BranchValues = {
  name: "",
  prefix: "",
  address: "",
  whatsapp: "",
  openingHours: "",
};

export function BranchForm({
  action,
  initialValues = EMPTY,
  canEditPrefix = true,
  readOnly = false,
  submitLabel,
}: BranchFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  // Campos controlados: conservan lo escrito si el servidor devuelve errores.
  const [values, setValues] = useState(initialValues);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const disabled = isPending || readOnly;

  function bind(field: keyof BranchValues) {
    return {
      id: field,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      error: errors?.[field],
      disabled,
    };
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input {...bind("name")} label="Nombre" required maxLength={80} />
      <div className="flex flex-col gap-1.5">
        <Input
          {...bind("prefix")}
          label="Prefijo del número de orden"
          required
          maxLength={3}
          autoCapitalize="characters"
          readOnly={!canEditPrefix}
          className="font-mono uppercase read-only:bg-muted"
          aria-describedby="prefix-help"
        />
        <p id="prefix-help" className="text-sm text-fg-muted">
          {canEditPrefix
            ? "3 letras. Ejemplo: TRU genera órdenes TRU-000001."
            : "El prefijo no se puede cambiar porque la sucursal ya tiene órdenes."}
        </p>
      </div>
      <Input {...bind("address")} label="Dirección" required maxLength={200} />
      <Input
        {...bind("whatsapp")}
        label="WhatsApp"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required
        placeholder="987 654 321"
      />
      <Input
        {...bind("openingHours")}
        label="Horario de atención"
        required
        maxLength={120}
        placeholder="Lun a sáb, 9:00 a 19:00"
      />

      {state && !state.ok ? (
        <p
          role="alert"
          className="rounded-lg border border-danger px-3 py-2 text-sm text-danger"
        >
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href="/configuracion/sucursales"
          className={buttonClassName("secondary")}
        >
          Cancelar
        </Link>
        <Button type="submit" disabled={disabled}>
          {isPending ? "Guardando…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
