"use client";

import { useActionState, useState } from "react";

import { OrderStatusBadge } from "@/components/order-status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Radio } from "@/components/ui/radio";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action-result";
import { orderStatusLabel } from "@/lib/order-status";
import { orderStatusChangeSchema } from "@/lib/schemas/order";
import type { BoardMove } from "@/services/orders";

import { changeOrderStatusAction } from "./actions";
import { FinishWorkForm } from "./finish-work-form";

/**
 * Confirmación de un cambio de estado: tablero del técnico (HU-14) y
 * clasificación de la garantía desde el detalle (HU-17). Si hay varias
 * opciones (por ejemplo, "Mal uso" y "Problema de software" van a la misma
 * columna), pide elegir una. Si la opción exige texto, sin texto no se puede
 * confirmar. "Trabajo terminado" abre su propio formulario con la liquidación
 * (HU-31).
 */
export function StatusMoveForm({
  order: card,
  moves,
  target,
  legend,
  onDone,
  onWideChange,
}: {
  /** La orden tal como la vio la persona (su estado es el esperado). */
  order: { id: string; number: string; status: OrderStatus };
  moves: readonly BoardMove[];
  /** Estado de destino ya elegido (columna del tablero); null si no hay. */
  target: OrderStatus | null;
  /** Pregunta sobre las opciones; por defecto se deduce del destino. */
  legend?: string;
  onDone: () => void;
  /** "Trabajo terminado" en un servicio directo pide un modal más ancho. */
  onWideChange?: (wide: boolean) => void;
}) {
  const toast = useToast();
  const [action, setAction] = useState(
    moves.length === 1 ? moves[0].action : "",
  );
  const [detail, setDetail] = useState("");
  const selected = moves.find((move) => move.action === action) ?? null;

  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await changeOrderStatusAction(card.id, previous, formData);
    if (result.ok && selected) {
      toast.success(
        `La orden ${card.number} pasó a “${orderStatusLabel(selected.to)}”.`,
      );
      onDone();
    }
    return result;
  }, null);

  const { isValid, errorFor, touch } = useFormValidation(
    orderStatusChangeSchema(selected?.detail?.error ?? null),
    { action, expectedStatus: card.status, detail },
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const detailError = errorFor("detail");

  if (selected?.action === "FINISH_WORK") {
    return (
      <FinishWorkForm
        order={card}
        onDone={onDone}
        onModeChange={(mode) => onWideChange?.(mode === "DIRECT")}
      />
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="expectedStatus" value={card.status} />

      {moves.length === 1 && selected ? (
        <p className="text-sm text-fg">
          <span className="font-medium">{selected.label}</span>: pasa a{" "}
          <OrderStatusBadge status={selected.to} />
        </p>
      ) : (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium text-fg">
            {legend ??
              (target
                ? `¿Por qué pasa a “${orderStatusLabel(target)}”?`
                : "¿A qué estado pasa?")}
          </legend>
          {moves.map((move) => (
            <Radio
              key={move.action}
              name="move"
              value={move.action}
              checked={action === move.action}
              onChange={() => setAction(move.action)}
              disabled={isPending}
            >
              <span className="flex flex-wrap items-center gap-2">
                {move.label}
                <span aria-hidden="true" className="text-fg-muted">
                  →
                </span>
                <span className="sr-only">pasa a</span>
                <OrderStatusBadge status={move.to} />
              </span>
            </Radio>
          ))}
        </fieldset>
      )}

      {selected?.detail ? (
        <div className="flex flex-col gap-1.5">
          <Textarea
            id="move-detail"
            name="detail"
            label={selected.detail.label}
            rows={4}
            maxLength={2000}
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            onBlur={() => touch("detail")}
            error={detailError}
            disabled={isPending}
            aria-describedby="move-detail-help"
          />
          <p id="move-detail-help" className="text-sm text-fg-muted">
            Obligatorio. Queda en el historial con tu nombre, la fecha y la
            hora.
          </p>
        </div>
      ) : null}

      {state && !state.ok && !detailError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={onDone}
          disabled={isPending}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!isValid || selected === null}
          pending={isPending}
        >
          {isPending ? "Guardando…" : "Confirmar"}
        </Button>
      </div>
    </form>
  );
}
