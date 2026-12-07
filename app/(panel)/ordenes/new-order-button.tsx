"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PlusIcon } from "@/components/icons/action-icons";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import type { OrderFormOptions } from "@/services/orders";

import {
  type InitialCustomer,
  type NewOrderDraft,
  OrderForm,
} from "./order-form";
import { DRAFTS_TAB_HREF } from "./list-query";

/**
 * "Nueva orden": abre el registro en un modal y, al guardar, abre su detalle.
 * Desde el detalle de un cliente, el formulario se abre con sus datos (HU-22).
 * Con `draft`, se abre solo y con los datos del borrador que se continúa; al
 * cerrarlo se vuelve a la pestaña de borradores.
 */
export function NewOrderButton({
  options,
  customer,
  draft,
  disabled = false,
}: {
  options: OrderFormOptions;
  customer?: InitialCustomer;
  draft?: NewOrderDraft;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(draft));
  const toast = useToast();
  const router = useRouter();
  const close = () => {
    setOpen(false);
    // Quita ?borrador= de la URL para que no se vuelva a abrir.
    if (draft) router.replace(DRAFTS_TAB_HREF);
  };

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
        title={draft ? "Continuar borrador" : "Nueva orden de servicio"}
        description="Registra el equipo que deja el cliente."
      >
        <OrderForm
          // Cada borrador empieza con su propio formulario.
          key={draft?.id ?? "nueva"}
          options={options}
          initialCustomer={customer}
          draft={draft}
          onSuccess={(order) => {
            setOpen(false);
            toast.success(`Orden ${order.number} registrada.`);
            router.push(`/ordenes/${order.id}`);
          }}
          onDraftSaved={(withPhotos) => {
            setOpen(false);
            toast.success(
              withPhotos
                ? "Borrador guardado, sin las fotos. Está en la pestaña Borradores."
                : "Borrador guardado. Está en la pestaña Borradores.",
            );
            router.push(DRAFTS_TAB_HREF);
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}
