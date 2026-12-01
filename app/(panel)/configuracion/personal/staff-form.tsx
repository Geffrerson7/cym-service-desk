"use client";

import { type ChangeEvent, useActionState, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { staffBranchSchema, staffCreateSchema } from "@/lib/schemas/staff";

import { changeStaffBranchAction, createStaffAction } from "./actions";

export type BranchChoice = { id: string; name: string };

function useModalAction(
  action: (
    previous: ActionResult<null> | null,
    formData: FormData,
  ) => Promise<ActionResult<null>>,
  onSuccess: () => void,
) {
  return useActionState<ActionResult<null> | null, FormData>(
    async (previous, formData) => {
      const result = await action(previous, formData);
      if (result.ok) onSuccess();
      return result;
    },
    null,
  );
}

function FormError({ state }: { state: ActionResult<null> | null }) {
  if (!state || state.ok) return null;
  return <Alert variant="error">{state.error}</Alert>;
}

function FormButtons({
  isPending,
  canSubmit,
  submitLabel,
  onCancel,
}: {
  isPending: boolean;
  /** false mientras falte un campo o alguno tenga error. */
  canSubmit: boolean;
  submitLabel: string;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onCancel} disabled={isPending}>
        Cancelar
      </Button>
      <Button type="submit" disabled={isPending || !canSubmit}>
        {isPending ? "Guardando…" : submitLabel}
      </Button>
    </div>
  );
}

const EMPTY = { name: "", email: "", password: "", role: "", branchId: "" };
type Field = keyof typeof EMPTY;

/** Crear una cuenta del personal (HU-03, criterio 1). Se usa en un modal. */
export function StaffForm({
  branches,
  onSuccess,
  onCancel,
}: {
  /** Solo sucursales activas. */
  branches: BranchChoice[];
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [state, formAction, isPending] = useModalAction(
    createStaffAction,
    onSuccess,
  );
  // Controlados: conservan lo escrito si el servidor devuelve errores
  // y se validan en el navegador con el mismo esquema del servidor.
  const [values, setValues] = useState(EMPTY);
  const { isValid, errorFor, touch } = useFormValidation(
    staffCreateSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );

  function bind(field: Field) {
    return {
      id: field,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
    };
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input {...bind("name")} label="Nombre" required maxLength={80} />
      <Input
        {...bind("email")}
        label="Correo"
        type="email"
        inputMode="email"
        autoComplete="off"
        required
      />
      <div className="flex flex-col gap-1.5">
        <Input
          {...bind("password")}
          label="Contraseña inicial"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-describedby="password-help"
        />
        <p id="password-help" className="text-sm text-fg-muted">
          Al menos 8 caracteres. Entrégala a la persona por un medio seguro.
        </p>
      </div>
      <Select {...bind("role")} label="Rol" required>
        <option value="">Elige el rol</option>
        <option value="ADMIN_SUCURSAL">Administrador de sucursal</option>
        <option value="TECNICO">Técnico</option>
      </Select>
      <Select {...bind("branchId")} label="Sucursal" required>
        <option value="">Elige la sucursal</option>
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </Select>
      <FormError state={state} />
      <FormButtons
        isPending={isPending}
        canSubmit={isValid}
        submitLabel="Crear cuenta"
        onCancel={onCancel}
      />
    </form>
  );
}

/** Cambiar a la persona de sucursal (HU-03, criterio 4). Se usa en un modal. */
export function ChangeBranchForm({
  memberId,
  branches,
  onSuccess,
  onCancel,
}: {
  memberId: string;
  /** Sucursales activas distintas de la actual. */
  branches: BranchChoice[];
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [state, formAction, isPending] = useModalAction(
    changeStaffBranchAction.bind(null, memberId),
    onSuccess,
  );
  const [branchId, setBranchId] = useState("");
  const { isValid, errorFor, touch } = useFormValidation(
    staffBranchSchema,
    { branchId },
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const fieldError = errorFor("branchId");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Select
        id="branchId"
        name="branchId"
        label="Nueva sucursal"
        required
        value={branchId}
        onChange={(event) => setBranchId(event.target.value)}
        onBlur={() => touch("branchId")}
        error={fieldError}
        disabled={isPending}
      >
        <option value="">Elige la sucursal</option>
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </Select>
      {fieldError ? null : <FormError state={state} />}
      <FormButtons
        isPending={isPending}
        canSubmit={isValid}
        submitLabel="Cambiar de sucursal"
        onCancel={onCancel}
      />
    </form>
  );
}
