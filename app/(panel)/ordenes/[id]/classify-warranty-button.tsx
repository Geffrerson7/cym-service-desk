"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { BoardMove } from "@/services/orders";

import { StatusMoveForm } from "../status-move-form";

/**
 * "Evaluar causa de la falla" (HU-17) desde el detalle de la orden: el mismo
 * formulario del tablero, con las tres opciones del cuadro y el motivo
 * obligatorio. El servidor vuelve a validar la transición al guardar.
 */
export function ClassifyWarrantyButton({
  order,
  moves,
}: {
  order: { id: string; number: string; status: OrderStatus };
  moves: readonly BoardMove[];
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <Button onClick={() => setOpen(true)} className="self-start">
        Evaluar causa de la falla
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Causa de la falla · ${order.number}`}
        description="Mal uso o software pasan a servicio técnico; un defecto de fábrica va al servicio técnico autorizado de la marca."
      >
        <StatusMoveForm
          order={order}
          moves={moves}
          target={null}
          legend="¿Cuál es la causa de la falla?"
          onDone={close}
        />
      </Dialog>
    </>
  );
}
