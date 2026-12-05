"use client";

import { useActionState, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { trackingAccessSchema } from "@/lib/schemas/tracking";

import { verifyTrackingAction } from "./actions";

/** Pide el DNI o RUC del titular antes de mostrar la orden (HU-20). */
export function TrackingAccessForm({ token }: { token: string }) {
  const [values, setValues] = useState({ document: "" });
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(
    (previous, formData) => verifyTrackingAction(token, previous, formData),
    null,
  );
  const { isValid, errorFor, touch } = useFormValidation(
    trackingAccessSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const documentError = errorFor("document");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input
        id="tracking-document"
        name="document"
        label="DNI o RUC del titular"
        inputMode="numeric"
        autoComplete="off"
        maxLength={11}
        required
        value={values.document}
        onChange={(event) => setValues({ document: event.target.value })}
        onBlur={() => touch("document")}
        error={documentError}
        disabled={isPending}
      />

      {state && !state.ok && !documentError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <Button
        type="submit"
        disabled={!isValid}
        pending={isPending}
        className="w-full"
      >
        {isPending ? "Verificando…" : "Ver el estado"}
      </Button>
    </form>
  );
}
