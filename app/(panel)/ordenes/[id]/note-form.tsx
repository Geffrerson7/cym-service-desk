"use client";

import { useActionState, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { orderNoteSchema } from "@/lib/schemas/order";

import { addOrderNoteAction } from "./actions";

/** Nota del trabajo realizado (HU-13). Queda en el historial y no se puede editar. */
export function NoteForm({ orderId }: { orderId: string }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await addOrderNoteAction(orderId, previous, formData);
    if (result.ok) {
      setNote("");
      toast.success("Nota guardada en el historial.");
    }
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    orderNoteSchema,
    { note },
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const fieldError = errorFor("note");

  return (
    <form action={formAction} className="flex flex-col gap-3" noValidate>
      <div className="flex flex-col gap-1.5">
        <Textarea
          id="note"
          name="note"
          label="Nota del trabajo"
          rows={3}
          maxLength={2000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onBlur={() => {
            // Salir del campo vacío sin escribir no muestra error.
            if (note) touch("note");
          }}
          error={fieldError}
          disabled={isPending}
          aria-describedby="note-help"
          placeholder="Qué revisaste, qué hiciste o qué falta."
        />
        <p id="note-help" className="text-sm text-fg-muted">
          Queda en el historial con tu nombre, la fecha y la hora. No se puede
          editar ni borrar.
        </p>
      </div>
      {state && !state.ok && !fieldError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}
      <div>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : "Guardar nota"}
        </Button>
      </div>
    </form>
  );
}
