"use client";

import { useActionState, useState } from "react";

import { PackageIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action-result";
import { orderDeliverySchema } from "@/lib/schemas/order";

import { deliverOrderAction } from "./actions";

/**
 * "Registrar entrega" (HU-15). Antes de confirmar muestra los accesorios
 * registrados al ingreso para verificarlos con el cliente (criterio 3).
 */
export function DeliverOrderButton({
  orderId,
  orderNumber,
  status,
  accessories,
  hasAccessories,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  /** Estado que ve el administrador; si cambia antes de guardar, se rechaza. */
  status: OrderStatus;
  /** Texto de los accesorios ("Cargador, Mouse" o "Sin accesorios"). */
  accessories: string;
  hasAccessories: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <>
      <Button disabled={disabled} onClick={() => setOpen(true)}>
        <PackageIcon className="size-4" />
        Registrar entrega
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Registrar entrega · ${orderNumber}`}
        description="La orden pasa a Entregado y ya no admite cambios de estado."
      >
        <DeliverForm
          orderId={orderId}
          status={status}
          accessories={accessories}
          hasAccessories={hasAccessories}
          onSuccess={() => {
            close();
            toast.success(`La orden ${orderNumber} quedó entregada.`);
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function DeliverForm({
  orderId,
  status,
  accessories,
  hasAccessories,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  status: OrderStatus;
  accessories: string;
  hasAccessories: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await deliverOrderAction(orderId, previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor } = useFormValidation(
    orderDeliverySchema,
    { expectedStatus: status, accessoriesChecked: checked },
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const checkError = errorFor("accessoriesChecked");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="expectedStatus" value={status} />

      <section className="flex flex-col gap-1 rounded-lg bg-muted px-4 py-3">
        <h3 className="text-sm font-medium text-fg">
          Accesorios registrados al ingreso
        </h3>
        <p className={hasAccessories ? "text-fg" : "text-fg-muted"}>
          {accessories}
        </p>
      </section>

      <div className="flex flex-col gap-1">
        <Checkbox
          name="accessoriesChecked"
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
          disabled={isPending}
          aria-describedby={checkError ? "accessories-error" : undefined}
        >
          {hasAccessories
            ? "Verifiqué con el cliente el equipo y los accesorios de la lista."
            : "Verifiqué el equipo con el cliente."}
        </Checkbox>
        {checkError ? (
          <p id="accessories-error" className="text-sm text-danger">
            {checkError}
          </p>
        ) : null}
      </div>

      {state && !state.ok && !checkError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : "Confirmar entrega"}
        </Button>
      </div>
    </form>
  );
}
