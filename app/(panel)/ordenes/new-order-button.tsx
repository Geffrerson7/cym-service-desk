"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PlusIcon } from "@/components/icons/action-icons";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import type { OrderFormOptions } from "@/services/orders";

import { type InitialCustomer, OrderForm } from "./order-form";

/**
 * "Nueva orden": abre el registro en un modal y, al guardar, abre su detalle.
 * Desde el detalle de un cliente, el formulario se abre con sus datos (HU-22).
 */
export function NewOrderButton({
  options,
  customer,
  disabled = false,
}: {
  options: OrderFormOptions;
  customer?: InitialCustomer;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const close = () => setOpen(false);

  return (
    <>
      <Button disabled={disabled} onClick={() => setOpen(true)}>
        <PlusIcon className="size-4" />
        Nueva orden
      </Button>
      <Dialog
        open={open}
        onClose={close}
        size="lg"
        title="Nueva orden de servicio"
        description="Registra el equipo que deja el cliente."
      >
        <OrderForm
          options={options}
          initialCustomer={customer}
          onSuccess={(order) => {
            close();
            toast.success(`Orden ${order.number} registrada.`);
            router.push(`/ordenes/${order.id}`);
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}
