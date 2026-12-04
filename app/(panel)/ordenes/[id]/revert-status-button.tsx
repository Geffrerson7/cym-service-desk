"use client";

import { useActionState, useState } from "react";

import { RestoreIcon } from "@/components/icons/action-icons";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action-result";
import { orderStatusLabel } from "@/lib/order-status";
import { orderRevertSchema } from "@/lib/schemas/order";

import { revertOrderStatusAction } from "./actions";

/**
 * "Deshacer último estado" (solo ADMIN_GENERAL): la orden vuelve al estado
 * anterior según su historial. Pide el motivo y avisa qué datos se limpian.
 */
export function RevertStatusButton({
  orderId,
  orderNumber,
  current,
  target,
  effect,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  current: OrderStatus;
  target: OrderStatus;
  /** Datos que se limpian al volver, o null. */
  effect: string | null;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <>
      <Button
        variant="danger-outline"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <RestoreIcon className="size-4" />
        Deshacer último estado
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Deshacer último estado · ${orderNumber}`}
        description="Solo el administrador general puede hacerlo. Queda en el historial."
      >
        <RevertForm
          orderId={orderId}
          current={current}
          target={target}
          effect={effect}
          onSuccess={() => {
            close();
            toast.success(
              `La orden ${orderNumber} volvió a “${orderStatusLabel(target)}”.`,
            );
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function RevertForm({
  orderId,
  current,
  target,
  effect,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  current: OrderStatus;
  target: OrderStatus;
  effect: string | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await revertOrderStatusAction(orderId, previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    orderRevertSchema,
    { expectedStatus: current, reason },
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const reasonError = errorFor("reason");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="expectedStatus" value={current} />

      <p className="flex flex-wrap items-center gap-1.5 text-sm text-fg">
        <OrderStatusBadge status={current} />
        <span aria-hidden="true" className="text-fg-muted">
          →
        </span>
        <span className="sr-only">vuelve a</span>
        <OrderStatusBadge status={target} />
      </p>
      {effect ? <Alert variant="info">{effect}</Alert> : null}

      <Textarea
        id="revert-reason"
        name="reason"
        label="Motivo"
        rows={3}
        maxLength={300}
        required
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        onBlur={() => touch("reason")}
        error={reasonError}
        disabled={isPending}
        placeholder="Por ejemplo: el técnico marcó Servicio directo por error."
      />

      {state && !state.ok && !reasonError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="danger"
          disabled={!isValid}
          pending={isPending}
        >
          {isPending ? "Guardando…" : "Deshacer"}
        </Button>
      </div>
    </form>
  );
}
