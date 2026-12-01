"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { ActionResult } from "@/lib/action-result";

type StateAction = (
  previous: ActionResult<null> | null,
  formData: FormData,
) => Promise<ActionResult<null>>;

function ErrorMessage({ state }: { state: ActionResult<null> | null }) {
  if (!state || state.ok) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {state.error}
    </p>
  );
}

/** Cambiar a la persona de sucursal (HU-03, criterio 4). */
export function ChangeBranchForm({
  action,
  branches,
  currentBranchId,
  readOnly,
}: {
  action: StateAction;
  /** Solo sucursales activas. */
  branches: { id: string; name: string }[];
  currentBranchId: string | null;
  readOnly: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const options = branches.filter((branch) => branch.id !== currentBranchId);
  const fieldError =
    state && !state.ok ? state.fieldErrors?.branchId : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Select
        id="branchId"
        name="branchId"
        label="Nueva sucursal"
        required
        defaultValue=""
        error={fieldError}
        disabled={isPending || readOnly || options.length === 0}
      >
        <option value="">
          {options.length === 0
            ? "No hay otras sucursales activas"
            : "Elige la sucursal"}
        </option>
        {options.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </Select>
      {fieldError ? null : <ErrorMessage state={state} />}
      <div>
        <Button
          type="submit"
          variant="secondary"
          disabled={isPending || readOnly || options.length === 0}
        >
          {isPending ? "Guardando…" : "Cambiar de sucursal"}
        </Button>
      </div>
    </form>
  );
}

/** Desactivar o reactivar la cuenta (HU-03, criterio 5). */
export function StaffStatusForm({
  action,
  isActive,
  readOnly,
}: {
  action: (previous: ActionResult<null> | null) => Promise<ActionResult<null>>;
  isActive: boolean;
  readOnly: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <p className="text-sm text-fg-muted">
        {isActive
          ? "La persona ya no podrá iniciar sesión, se cerrarán sus sesiones abiertas y no aparecerá para asignarle órdenes."
          : "La persona podrá volver a iniciar sesión con su contraseña."}
      </p>
      <ErrorMessage state={state} />
      <div>
        <Button
          type="submit"
          variant={isActive ? "danger" : "secondary"}
          disabled={isPending || readOnly}
        >
          {isPending
            ? "Guardando…"
            : isActive
              ? "Desactivar cuenta"
              : "Reactivar cuenta"}
        </Button>
      </div>
    </form>
  );
}
