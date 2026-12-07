"use client";

import { useActionState, useState } from "react";

import { PackageIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Radio } from "@/components/ui/radio";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action-result";
import { formatPEN } from "@/lib/money";
import { PAYMENT_METHOD_LABELS } from "@/lib/order-labels";
import { orderDeliverySchema } from "@/lib/schemas/order";

import { deliverOrderAction } from "./actions";

const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[];

/**
 * "Registrar entrega" (HU-15) con el cobro (HU-33). Antes de confirmar
 * muestra los accesorios registrados al ingreso para verificarlos con el
 * cliente y el total de la liquidación; si es mayor a S/ 0, pide el método de
 * pago. El monto lo calcula el servidor.
 */
export function DeliverOrderButton({
  orderId,
  orderNumber,
  status,
  accessories,
  hasAccessories,
  totalCents,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  /** Estado que ve el administrador; si cambia antes de guardar, se rechaza. */
  status: OrderStatus;
  /** Texto de los accesorios ("Cargador, Mouse" o "Sin accesorios"). */
  accessories: string;
  hasAccessories: boolean;
  /** Total de la liquidación (HU-32); null si no se puede calcular. */
  totalCents: number | null;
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
          totalCents={totalCents}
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
  totalCents,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  status: OrderStatus;
  accessories: string;
  hasAccessories: boolean;
  totalCents: number | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const charges = totalCents !== null && totalCents > 0;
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
    {
      expectedStatus: status,
      accessoriesChecked: checked,
      expectedTotalCents: String(totalCents ?? 0),
      paymentMethod: method,
    },
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const checkError = errorFor("accessoriesChecked");
  const methodError = errorFor("paymentMethod");
  // Criterio 2: con monto, sin método no se confirma; sin liquidación, tampoco.
  const canConfirm =
    isValid && totalCents !== null && (!charges || method !== "");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="expectedStatus" value={status} />
      <input
        type="hidden"
        name="expectedTotalCents"
        value={String(totalCents ?? 0)}
      />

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

      {totalCents === null ? (
        <Alert variant="error">
          No se puede cobrar: la orden se terminó sin registrar lo ejecutado.
          Pide al administrador general que deshaga el último cambio para que el
          técnico lo registre.
        </Alert>
      ) : (
        <section className="flex flex-col gap-4 border-t border-line pt-4">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="font-medium text-fg">Total a cobrar</h3>
            <p className="font-mono text-xl font-semibold text-fg">
              {formatPEN(totalCents)}
            </p>
          </div>
          {charges ? (
            <fieldset
              className="flex flex-col gap-1"
              aria-describedby={methodError ? "payment-error" : undefined}
            >
              <legend className="mb-1 text-sm font-medium text-fg">
                Método de pago
              </legend>
              <div className="grid grid-cols-2 gap-x-4">
                {PAYMENT_METHODS.map((option) => (
                  <Radio
                    key={option}
                    name="paymentMethod"
                    value={option}
                    checked={method === option}
                    onChange={() => setMethod(option)}
                    disabled={isPending}
                  >
                    {PAYMENT_METHOD_LABELS[option]}
                  </Radio>
                ))}
              </div>
              {methodError ? (
                <p id="payment-error" className="text-sm text-danger">
                  {methodError}
                </p>
              ) : null}
            </fieldset>
          ) : (
            <p className="text-sm text-fg-muted">
              Sin cobro: no hace falta registrar el método de pago.
            </p>
          )}
        </section>
      )}

      {state && !state.ok && !checkError && !methodError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!canConfirm} pending={isPending}>
          {isPending
            ? "Guardando…"
            : charges
              ? "Cobrar y entregar"
              : "Confirmar entrega"}
        </Button>
      </div>
    </form>
  );
}
