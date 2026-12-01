"use client";

import { type ChangeEvent, useActionState, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import type { DaySchedule } from "@/lib/schedule";
import { branchSchema } from "@/lib/schemas/branch";

import {
  ScheduleField,
  type ScheduleState,
  scheduleFromState,
  scheduleStateFrom,
} from "./schedule-field";

export type BranchValues = {
  name: string;
  prefix: string;
  address: string;
  whatsapp: string;
  openingSchedule: DaySchedule[];
};

type TextField = Exclude<keyof BranchValues, "openingSchedule">;

type BranchFormProps = {
  action: (
    previous: ActionResult<null> | null,
    formData: FormData,
  ) => Promise<ActionResult<null>>;
  initialValues?: BranchValues;
  /** false cuando la sucursal ya emitió órdenes (el prefijo queda fijo). */
  canEditPrefix?: boolean;
  submitLabel: string;
  onSuccess: () => void;
  onCancel: () => void;
};

const EMPTY: BranchValues = {
  name: "",
  prefix: "",
  address: "",
  whatsapp: "",
  // Sugerencia inicial para una sucursal nueva: lunes a sábado, 9:00 a 18:00.
  openingSchedule: [1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    opens: "09:00",
    closes: "18:00",
  })),
};

/** Formulario de sucursal (se usa dentro de un modal). */
export function BranchForm({
  action,
  initialValues = EMPTY,
  canEditPrefix = true,
  submitLabel,
  onSuccess,
  onCancel,
}: BranchFormProps) {
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await action(previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  // Campos controlados: conservan lo escrito si el servidor devuelve errores
  // y permiten validar en el navegador con el mismo esquema del servidor.
  const [values, setValues] = useState(initialValues);
  const [days, setDays] = useState<ScheduleState>(() =>
    scheduleStateFrom(initialValues.openingSchedule),
  );
  const { isValid, errorFor, touch } = useFormValidation(
    branchSchema,
    { ...values, openingSchedule: scheduleFromState(days) },
    state && !state.ok ? state.fieldErrors : undefined,
  );

  function bind(field: TextField) {
    return {
      id: field,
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
      {/* Dos columnas desde lg: datos a la izquierda y horario (más ancho) a la derecha.
          Por debajo, una columna con desplazamiento dentro del modal. */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-x-8">
        <div className="flex flex-col gap-5">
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
          <Input
            {...bind("address")}
            label="Dirección"
            required
            maxLength={200}
          />
          <Input
            {...bind("whatsapp")}
            label="WhatsApp"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            placeholder="987 654 321"
          />
        </div>
        <ScheduleField
          days={days}
          onChange={(update) => {
            setDays(update);
            touch("openingSchedule");
          }}
          error={errorFor("openingSchedule")}
          disabled={isPending}
        />
      </div>

      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
