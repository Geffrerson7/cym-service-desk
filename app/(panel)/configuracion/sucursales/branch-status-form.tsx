"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

type BranchStatusFormProps = {
  action: (previous: ActionResult<null> | null) => Promise<ActionResult<null>>;
  isActive: boolean;
  readOnly: boolean;
};

/** Desactivar o reactivar una sucursal (HU-02, criterio 4). */
export function BranchStatusForm({
  action,
  isActive,
  readOnly,
}: BranchStatusFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <p className="text-sm text-fg-muted">
        {isActive
          ? "Una sucursal desactivada ya no aparece para registrar órdenes ni para recibir transferencias. Sus órdenes anteriores se siguen viendo."
          : "Al reactivarla, vuelve a aparecer para registrar órdenes y recibir transferencias."}
      </p>
      {state && !state.ok ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button
          type="submit"
          variant={isActive ? "danger" : "secondary"}
          disabled={isPending || readOnly}
        >
          {isPending
            ? "Guardando…"
            : isActive
              ? "Desactivar sucursal"
              : "Reactivar sucursal"}
        </Button>
      </div>
    </form>
  );
}
