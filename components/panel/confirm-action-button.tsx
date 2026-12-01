"use client";

import { useActionState, useState } from "react";

import type { ActionIconName } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";

type ConfirmActionButtonProps = {
  /** Server Action ya enlazada (por ejemplo, con .bind(null, id)). */
  action: () => Promise<ActionResult<null>>;
  triggerLabel: string;
  /** Texto extra solo para lectores de pantalla (por ejemplo, el nombre). */
  triggerSrLabel?: string;
  triggerVariant?: ButtonVariant;
  /** Si se indica, el disparador es un botón de ícono con tooltip (en tablas). */
  icon?: ActionIconName;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: ButtonVariant;
  /** Aviso (toast) cuando la acción sale bien. */
  successMessage: string;
  disabled?: boolean;
};

/** Botón que pide confirmación en un modal antes de ejecutar la acción. */
export function ConfirmActionButton({
  action,
  triggerLabel,
  triggerSrLabel,
  triggerVariant = "secondary",
  icon,
  title,
  description,
  confirmLabel,
  confirmVariant = "primary",
  successMessage,
  disabled = false,
}: ConfirmActionButtonProps) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <>
      {icon ? (
        <IconButton
          icon={icon}
          label={triggerLabel}
          srContext={triggerSrLabel}
          tone={confirmVariant === "danger" ? "danger" : "default"}
          disabled={disabled}
          onClick={() => setOpen(true)}
        />
      ) : (
        <Button
          variant={triggerVariant}
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          {triggerLabel}
          {triggerSrLabel ? (
            <span className="sr-only"> {triggerSrLabel}</span>
          ) : null}
        </Button>
      )}
      <Dialog
        open={open}
        onClose={close}
        title={title}
        description={description}
      >
        <ConfirmForm
          action={action}
          confirmLabel={confirmLabel}
          confirmVariant={confirmVariant}
          onSuccess={() => {
            close();
            toast.success(successMessage);
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function ConfirmForm({
  action,
  confirmLabel,
  confirmVariant,
  onSuccess,
  onCancel,
}: {
  action: () => Promise<ActionResult<null>>;
  confirmLabel: string;
  confirmVariant: ButtonVariant;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [state, formAction, isPending] =
    useActionState<ActionResult<null> | null>(async () => {
      const result = await action();
      if (result.ok) onSuccess();
      return result;
    }, null);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" variant={confirmVariant} disabled={isPending}>
          {isPending ? "Guardando…" : confirmLabel}
        </Button>
      </div>
    </form>
  );
}
