"use client";

import Link from "next/link";
import {
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
  useActionState,
  useId,
  useRef,
  useState,
} from "react";

import { LockIcon, MoveIcon } from "@/components/icons/action-icons";
import { OrderPriorityTag } from "@/components/order-priority-tag";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Radio } from "@/components/ui/radio";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action-result";
import { ORDER_TYPE_LABELS } from "@/lib/order-labels";
import { orderStatusLabel } from "@/lib/order-status";
import { orderStatusChangeSchema } from "@/lib/schemas/order";
import type {
  BoardCard,
  BoardMove,
  BoardTabKey,
  TechnicianBoard as Board,
} from "@/services/orders";

import { changeOrderStatusAction } from "./actions";

/** Movimiento por confirmar: la tarjeta y las opciones que llevan al destino. */
type PendingMove = {
  card: BoardCard;
  moves: BoardMove[];
  /** Columna donde se soltó la tarjeta; null si se abrió con "Mover a…". */
  target: OrderStatus | null;
};

/**
 * Tablero "Mis órdenes" del técnico (HU-14). Arrastrar y soltar nativo del
 * navegador y, en cada tarjeta, "Mover a…" (celular y teclado). Siempre pide
 * confirmación; si se cancela, la tarjeta no se mueve. Las opciones válidas
 * vienen del servidor (máquina de estados), que vuelve a validarlas al guardar.
 */
export function TechnicianBoard({ board }: { board: Board }) {
  const tabsId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Pestaña inicial: la primera con órdenes (si ninguna tiene, la primera).
  const [tabKey, setTabKey] = useState<BoardTabKey>(
    () =>
      board.tabs.find((tab) =>
        board.cards.some((card) =>
          tab.columns.some((column) => column.status === card.status),
        ),
      )?.key ?? board.tabs[0].key,
  );
  const tab = board.tabs.find((item) => item.key === tabKey) ?? board.tabs[0];
  const [dragging, setDragging] = useState<BoardCard | null>(null);
  const [over, setOver] = useState<OrderStatus | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);

  const validTargets = new Set(dragging?.moves.map((move) => move.to) ?? []);

  function handleDrop(event: DragEvent<HTMLElement>, status: OrderStatus) {
    event.preventDefault();
    setOver(null);
    if (!dragging) return;
    const moves = dragging.moves.filter((move) => move.to === status);
    if (moves.length > 0) {
      setPending({ card: dragging, moves, target: status });
    }
    setDragging(null);
  }

  function countFor(key: BoardTabKey): number {
    const statuses = new Set(
      board.tabs
        .find((item) => item.key === key)
        ?.columns.map((column) => column.status),
    );
    return board.cards.filter((card) => statuses.has(card.status)).length;
  }

  // Flechas, Inicio y Fin cambian de pestaña (patrón de pestañas de WAI-ARIA).
  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = board.tabs.findIndex((item) => item.key === tabKey);
    const last = board.tabs.length - 1;
    const next =
      event.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setTabKey(board.tabs[next].key);
    tabRefs.current[next]?.focus();
  }

  return (
    <>
      <div
        role="tablist"
        aria-label="Camino de la orden"
        className="flex flex-wrap gap-1 border-b border-line"
      >
        {board.tabs.map((item, index) => {
          const selected = item.key === tab.key;
          return (
            <button
              key={item.key}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`${tabsId}-tab-${item.key}`}
              aria-selected={selected}
              aria-controls={`${tabsId}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTabKey(item.key)}
              onKeyDown={handleTabKeyDown}
              className={`-mb-px inline-flex min-h-11 cursor-pointer items-center gap-2 border-b-2 px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none ${
                selected
                  ? "border-accent-ink text-fg"
                  : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              {item.label}
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-fg-muted">
                {countFor(item.key)}
                <span className="sr-only"> órdenes</span>
              </span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${tabsId}-panel`}
        aria-labelledby={`${tabsId}-tab-${tab.key}`}
        className="flex flex-col gap-3"
      >
        <p className="text-sm text-fg-muted">
          Arrastra una tarjeta a otra columna o usa “Mover a…”. Las columnas con
          candado no aceptan tarjetas: ahí actúa el administrador o el cliente.
        </p>
        {/* Desplazamiento horizontal solo dentro del tablero (si no cabe), nunca en la página. */}
        <div className="-mx-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
          <ol className="flex snap-x snap-mandatory items-start gap-3">
            {tab.columns.map((column) => {
              const cards = board.cards.filter(
                (card) => card.status === column.status,
              );
              const isValid =
                dragging !== null && validTargets.has(column.status);
              return (
                <BoardColumn
                  key={column.status}
                  status={column.status}
                  locked={column.locked}
                  count={cards.length}
                  state={
                    dragging === null
                      ? "idle"
                      : isValid
                        ? over === column.status
                          ? "over"
                          : "valid"
                        : "invalid"
                  }
                  onDragOver={(event) => {
                    if (!isValid) return;
                    // Sin preventDefault el navegador no permite soltar aquí.
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    if (over !== column.status) setOver(column.status);
                  }}
                  onDragLeave={(event) => {
                    const next = event.relatedTarget;
                    if (
                      next instanceof Node &&
                      event.currentTarget.contains(next)
                    ) {
                      return;
                    }
                    if (over === column.status) setOver(null);
                  }}
                  onDrop={(event) => handleDrop(event, column.status)}
                >
                  {cards.map((card) => (
                    <BoardCardItem
                      key={card.id}
                      card={card}
                      isDragging={dragging?.id === card.id}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", card.number);
                        setDragging(card);
                      }}
                      onDragEnd={() => {
                        setDragging(null);
                        setOver(null);
                      }}
                      onMove={() =>
                        setPending({ card, moves: card.moves, target: null })
                      }
                    />
                  ))}
                </BoardColumn>
              );
            })}
          </ol>
        </div>
      </div>

      <Dialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending ? `Mover la orden ${pending.card.number}` : ""}
        description={
          pending
            ? `Ahora está en “${orderStatusLabel(pending.card.status)}”.`
            : undefined
        }
      >
        {pending ? (
          <MoveForm pending={pending} onDone={() => setPending(null)} />
        ) : null}
      </Dialog>
    </>
  );
}

// Clases completas y literales por estado de la columna durante el arrastre.
const COLUMN_STATE = {
  idle: "border-line",
  valid: "border-dashed border-accent-ink",
  over: "border-dashed border-accent-ink ring-2 ring-ring",
  invalid: "border-line opacity-50",
} as const;

function BoardColumn({
  status,
  locked,
  count,
  state,
  onDragOver,
  onDragLeave,
  onDrop,
  children,
}: {
  status: OrderStatus;
  locked: boolean;
  count: number;
  state: keyof typeof COLUMN_STATE;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDragLeave: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <li
      aria-labelledby={titleId}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      // En el celular, columnas de ancho fijo con desplazamiento; desde sm:,
      // las columnas se reparten el ancho disponible.
      className={`flex w-[80vw] max-w-72 shrink-0 snap-start flex-col gap-3 rounded-xl border-2 bg-muted p-2 transition-colors sm:w-auto sm:max-w-none sm:min-w-40 sm:flex-1 sm:basis-0 ${COLUMN_STATE[state]}`}
    >
      {/* El aviso del candado va en su propia línea y puede partirse: en
          columnas angostas nunca se desborda sobre la columna siguiente. */}
      <header className="flex min-w-0 flex-col gap-1.5">
        <h2 id={titleId} className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={status} wrap />
          <span className="text-sm font-medium text-fg-muted">
            {count}
            <span className="sr-only"> órdenes</span>
          </span>
        </h2>
        {locked ? (
          <p className="flex items-start gap-1.5 text-xs text-fg-muted">
            <LockIcon className="mt-px size-3.5 shrink-0" />
            No acepta tarjetas: aquí actúa el administrador o el cliente.
          </p>
        ) : null}
      </header>
      {count === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-sm text-fg-muted">
          Sin órdenes
        </p>
      ) : (
        <ul className="flex flex-col gap-3">{children}</ul>
      )}
    </li>
  );
}

function BoardCardItem({
  card,
  isDragging,
  onDragStart,
  onDragEnd,
  onMove,
}: {
  card: BoardCard;
  isDragging: boolean;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onMove: () => void;
}) {
  const canMove = card.moves.length > 0;
  return (
    <li
      draggable={canMove}
      onDragStart={canMove ? onDragStart : undefined}
      onDragEnd={onDragEnd}
      className={`flex flex-col gap-2 rounded-lg border border-line bg-card p-2.5 shadow-sm ${
        canMove ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-50" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/ordenes/${card.id}`}
          draggable={false}
          className="rounded font-mono font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
        >
          {card.number}
        </Link>
        {card.isPriority ? <OrderPriorityTag /> : null}
      </div>
      <p className="text-sm font-medium text-fg">
        {card.equipmentTypeName} · {ORDER_TYPE_LABELS[card.type]}
      </p>
      <p
        className="line-clamp-2 text-sm text-fg-muted"
        title={card.reportedFault}
      >
        {card.reportedFault}
      </p>
      {canMove ? (
        <Button
          type="button"
          variant="secondary"
          onClick={onMove}
          aria-label={`Mover la orden ${card.number} a otro estado`}
          className="self-start"
        >
          <MoveIcon className="size-4" />
          Mover a…
        </Button>
      ) : (
        <p className="text-xs text-fg-muted">
          Sin acciones para ti en este estado.
        </p>
      )}
    </li>
  );
}

/**
 * Confirmación del movimiento. Si hay varias opciones (por ejemplo, "Mal uso"
 * y "Problema de software" van a la misma columna), pide elegir una. Si la
 * opción exige texto, sin texto no se puede confirmar.
 */
function MoveForm({
  pending,
  onDone,
}: {
  pending: PendingMove;
  onDone: () => void;
}) {
  const { card, moves, target } = pending;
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
            {target
              ? `¿Por qué pasa a “${orderStatusLabel(target)}”?`
              : "¿A qué estado pasa?"}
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
