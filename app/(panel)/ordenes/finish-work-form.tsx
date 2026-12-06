"use client";

import {
  type ChangeEvent,
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";

import { PlusIcon } from "@/components/icons/action-icons";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action-result";
import { formatPEN, parseMoneyToCents, sanitizeMoneyInput } from "@/lib/money";
import {
  type FinishWorkValues,
  finishWorkSchema,
  MAX_SETTLEMENT_LINES,
  SETTLEMENT_WITHOUT_LINES,
} from "@/lib/schemas/settlement";
import { fieldErrorsByPathFromZod } from "@/lib/validation";
import type { FinishWorkForm as FinishWorkData } from "@/services/work-settlement";

import { finishWorkAction, getFinishWorkFormAction } from "./actions";

const TYPE_LABELS = { SERVICE: "Servicio", PART: "Repuesto" } as const;

type DirectLine = {
  key: string;
  type: "SERVICE" | "PART";
  description: string;
  price: string;
};

let keySeed = 0;
function emptyLine(): DirectLine {
  keySeed += 1;
  return { key: `w${keySeed}`, type: "SERVICE", description: "", price: "" };
}

/**
 * "Trabajo terminado" con la liquidación (HU-31). Con cotización aprobada, el
 * técnico marca qué servicios y repuestos aprobados ejecutó (criterio 1); en
 * un servicio directo, agrega cada uno con su precio (criterio 2). Siempre
 * pide el trabajo realizado, que queda en el historial.
 */
export function FinishWorkForm({
  order,
  onDone,
  onModeChange,
}: {
  order: { id: string; number: string; status: OrderStatus };
  onDone: () => void;
  /** Avisa el modo al cargar: el servicio directo pide un modal más ancho. */
  onModeChange?: (mode: FinishWorkData["mode"]) => void;
}) {
  const [loaded, setLoaded] = useState<ActionResult<FinishWorkData> | null>(
    null,
  );
  const [, startLoading] = useTransition();
  // La última función recibida, sin volver a cargar el formulario si cambia.
  const modeChange = useRef(onModeChange);
  useEffect(() => {
    modeChange.current = onModeChange;
  });

  useEffect(() => {
    startLoading(async () => {
      const result = await getFinishWorkFormAction(order.id);
      setLoaded(result);
      if (result.ok) modeChange.current?.(result.data.mode);
    });
  }, [order.id]);

  if (!loaded) {
    return (
      <p
        className="flex items-center gap-2 text-sm text-fg-muted"
        role="status"
      >
        <Spinner className="size-4" />
        Cargando lo aprobado…
      </p>
    );
  }
  if (!loaded.ok) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="error">{loaded.error}</Alert>
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onDone}>
            Cerrar
          </Button>
        </div>
      </div>
    );
  }
  return <FinishWorkFields order={order} form={loaded.data} onDone={onDone} />;
}

function FinishWorkFields({
  order,
  form,
  onDone,
}: {
  order: { id: string; number: string };
  form: FinishWorkData;
  onDone: () => void;
}) {
  const toast = useToast();
  const [detail, setDetail] = useState("");
  // Con cotización: todo lo aprobado viene marcado; el técnico desmarca lo que no hizo.
  const [executed, setExecuted] = useState<ReadonlySet<string>>(
    () =>
      new Set(form.mode === "QUOTE" ? form.items.map((i) => i.optionId) : []),
  );
  const [lines, setLines] = useState<DirectLine[]>(() => [emptyLine()]);
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());

  const values: FinishWorkValues =
    form.mode === "QUOTE"
      ? { mode: "QUOTE", detail, executedOptionIds: [...executed] }
      : {
          mode: "DIRECT",
          detail,
          lines: lines.map(({ type, description, price }) => ({
            type,
            description,
            price,
          })),
        };

  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await finishWorkAction(order.id, previous, formData);
    if (result.ok) {
      toast.success(
        `La orden ${order.number} pasó a “Listo para entrega” con su liquidación.`,
      );
      onDone();
    }
    return result;
  }, null);

  const validation = finishWorkSchema.safeParse(values);
  const errors = validation.success
    ? {}
    : fieldErrorsByPathFromZod(validation.error);
  const serverErrors = state && !state.ok ? state.fieldErrors : undefined;
  function errorFor(path: string): string | undefined {
    return (
      (touched.has(path) ? errors[path] : undefined) ?? serverErrors?.[path]
    );
  }
  function touch(path: string) {
    setTouched((previous) =>
      previous.has(path) ? previous : new Set(previous).add(path),
    );
  }
  function updateLine(index: number, change: Partial<DirectLine>) {
    setLines((previous) =>
      previous.map((line, position) =>
        position === index ? { ...line, ...change } : line,
      ),
    );
  }

  const total =
    form.mode === "QUOTE"
      ? form.items
          .filter((item) => executed.has(item.optionId))
          .reduce((sum, item) => sum + item.priceCents, 0)
      : lines.reduce<number | null>((sum, line) => {
          const cents = parseMoneyToCents(line.price);
          return sum === null || cents === null ? null : sum + cents;
        }, 0);
  const fieldErrorShown = Object.keys(errors).some((path) => errorFor(path));

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="settlement" value={JSON.stringify(values)} />

      <p className="flex flex-wrap items-center gap-2 text-sm text-fg">
        <span className="font-medium">Trabajo terminado</span>: pasa a
        <OrderStatusBadge status="LISTO_PARA_ENTREGA" />
      </p>

      {form.mode === "QUOTE" ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium text-fg">
            ¿Qué ejecutaste de lo que aprobó el cliente?
          </legend>
          {form.items.map((item) => (
            <Checkbox
              key={item.optionId}
              checked={executed.has(item.optionId)}
              onChange={(event) => {
                const checked = event.target.checked;
                setExecuted((previous) => {
                  const next = new Set(previous);
                  if (checked) next.add(item.optionId);
                  else next.delete(item.optionId);
                  return next;
                });
                touch("executedOptionIds");
              }}
              disabled={isPending}
            >
              <span className="flex flex-1 flex-wrap justify-between gap-x-4">
                <span>
                  <span className="text-fg-muted">
                    {TYPE_LABELS[item.type]}:
                  </span>{" "}
                  {item.description}
                </span>
                <span className="font-mono">{formatPEN(item.priceCents)}</span>
              </span>
            </Checkbox>
          ))}
          {errorFor("executedOptionIds") ? (
            <p className="text-sm text-danger">
              {errorFor("executedOptionIds")}
            </p>
          ) : null}
        </fieldset>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-fg-muted">
            Servicio directo: agrega cada servicio y repuesto que ejecutaste,
            con su precio.
          </p>
          {lines.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-fg-muted">
              {SETTLEMENT_WITHOUT_LINES}
            </p>
          ) : (
            <ol className="flex flex-col gap-4">
              {lines.map((line, index) => {
                const base = `lines.${index}`;
                return (
                  <li
                    key={line.key}
                    className="grid gap-3 rounded-xl border border-line p-4 md:grid-cols-[9rem_minmax(0,1fr)_9rem_auto] md:items-start"
                  >
                    <Select
                      id={`${line.key}-type`}
                      label={`${index + 1}. Tipo`}
                      value={line.type}
                      disabled={isPending}
                      onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                        updateLine(index, {
                          type:
                            event.target.value === "PART" ? "PART" : "SERVICE",
                        })
                      }
                    >
                      <option value="SERVICE">Servicio</option>
                      <option value="PART">Repuesto</option>
                    </Select>
                    <Input
                      id={`${line.key}-description`}
                      label="Descripción"
                      value={line.description}
                      maxLength={200}
                      required
                      autoComplete="off"
                      disabled={isPending}
                      error={errorFor(`${base}.description`)}
                      onBlur={() => touch(`${base}.description`)}
                      onChange={(event) =>
                        updateLine(index, { description: event.target.value })
                      }
                    />
                    <Input
                      id={`${line.key}-price`}
                      label="Precio (S/)"
                      value={line.price}
                      inputMode="decimal"
                      maxLength={12}
                      required
                      autoComplete="off"
                      disabled={isPending}
                      error={errorFor(`${base}.price`)}
                      onBlur={() => touch(`${base}.price`)}
                      onChange={(event) =>
                        updateLine(index, {
                          price: sanitizeMoneyInput(event.target.value),
                        })
                      }
                    />
                    {/* Alineado con los campos, debajo de sus etiquetas. */}
                    <IconButton
                      icon="remove"
                      label="Quitar línea"
                      srContext={line.description || `${index + 1}`}
                      tone="danger"
                      disabled={isPending}
                      className="justify-self-end md:mt-6.5"
                      onClick={() =>
                        setLines((previous) =>
                          previous.filter((_, position) => position !== index),
                        )
                      }
                    />
                  </li>
                );
              })}
            </ol>
          )}
          <Button
            variant="secondary"
            className="self-start"
            disabled={isPending || lines.length >= MAX_SETTLEMENT_LINES}
            onClick={() => setLines((previous) => [...previous, emptyLine()])}
          >
            <PlusIcon className="size-4" />
            Agregar servicio o repuesto
          </Button>
        </div>
      )}

      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
        <p className="text-sm text-fg-muted">Total ejecutado</p>
        <p
          className="font-mono text-xl font-semibold text-fg"
          aria-live="polite"
        >
          {total === null ? "—" : formatPEN(total)}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Textarea
          id="finish-detail"
          label="Trabajo realizado"
          rows={4}
          maxLength={2000}
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
          onBlur={() => touch("detail")}
          error={errorFor("detail")}
          disabled={isPending}
          aria-describedby="finish-detail-help"
        />
        <p id="finish-detail-help" className="text-sm text-fg-muted">
          Obligatorio. Queda en el historial con tu nombre, la fecha y la hora.
        </p>
      </div>

      {state && !state.ok && !fieldErrorShown ? (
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
          disabled={!validation.success}
          pending={isPending}
        >
          {isPending ? "Guardando…" : "Confirmar"}
        </Button>
      </div>
    </form>
  );
}
