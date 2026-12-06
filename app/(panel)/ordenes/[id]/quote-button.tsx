"use client";

import { type ChangeEvent, useActionState, useState } from "react";

import {
  PencilIcon,
  PlusIcon,
  ReceiptIcon,
} from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Radio } from "@/components/ui/radio";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { formatPEN, parseMoneyToCents, sanitizeMoneyInput } from "@/lib/money";
import {
  MAX_PART_OPTIONS,
  MAX_QUOTE_ITEMS,
  QUOTE_WITHOUT_ITEMS,
  type QuoteFormValues,
  quoteSchema,
} from "@/lib/schemas/quote";
import { fieldErrorsByPathFromZod } from "@/lib/validation";

import { saveQuoteAction } from "./actions";

type PartOption = { key: string; description: string; price: string };
type ServiceLine = {
  key: string;
  type: "SERVICE";
  description: string;
  price: string;
};
type PartLine = {
  key: string;
  type: "PART";
  description: string;
  options: PartOption[];
  recommendedIndex: number;
};
type Line = ServiceLine | PartLine;

// Claves estables para las filas (React) que no se envían al servidor.
let keySeed = 0;
function newKey(): string {
  keySeed += 1;
  return `q${keySeed}`;
}

function emptyService(): ServiceLine {
  return { key: newKey(), type: "SERVICE", description: "", price: "" };
}

function emptyPart(): PartLine {
  return {
    key: newKey(),
    type: "PART",
    description: "",
    options: [{ key: newKey(), description: "", price: "" }],
    recommendedIndex: 0,
  };
}

function toLines(values: QuoteFormValues | null, partsOnly: boolean): Line[] {
  if (!values) return [partsOnly ? emptyPart() : emptyService()];
  return values.items.map((item) =>
    item.type === "SERVICE"
      ? { ...item, key: newKey() }
      : {
          ...item,
          key: newKey(),
          options: item.options.map((option) => ({
            ...option,
            key: newKey(),
          })),
        },
  );
}

function toValues(lines: Line[]): QuoteFormValues {
  return {
    items: lines.map((line) =>
      line.type === "SERVICE"
        ? {
            type: "SERVICE",
            description: line.description,
            price: line.price,
          }
        : {
            type: "PART",
            description: line.description,
            options: line.options.map((option) => ({
              description: option.description,
              price: option.price,
            })),
            recommendedIndex: line.recommendedIndex,
          },
    ),
  };
}

/** Total con la opción recomendada; null mientras falte algún precio válido. */
function previewTotal(lines: Line[]): number | null {
  let total = 0;
  for (const line of lines) {
    const price =
      line.type === "SERVICE"
        ? line.price
        : line.options[line.options.length === 1 ? 0 : line.recommendedIndex]
            ?.price;
    const cents = price === undefined ? null : parseMoneyToCents(price);
    if (cents === null) return null;
    total += cents;
  }
  return total;
}

/**
 * "Registrar cotización" o "Corregir cotización" (HU-26): servicios y
 * repuestos con sus opciones, en un modal. Solo administradores.
 */
export function QuoteButton({
  orderId,
  orderNumber,
  current,
  partsOnly,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  /** Cotización pendiente para corregirla; null si se registra una nueva. */
  current: QuoteFormValues | null;
  partsOnly: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  const isCorrection = current !== null;

  return (
    <>
      <Button
        variant={isCorrection ? "secondary" : "primary"}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="self-start"
      >
        {isCorrection ? (
          <PencilIcon className="size-4" />
        ) : (
          <ReceiptIcon className="size-4" />
        )}
        {isCorrection ? "Corregir cotización" : "Registrar cotización"}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        size="lg"
        title={`${isCorrection ? "Corregir cotización" : "Cotización"} · ${orderNumber}`}
        description={
          partsOnly
            ? "Reingreso por garantía de servicio: solo se cotizan repuestos nuevos."
            : "Si un repuesto tiene varias opciones, el total se calcula con la recomendada."
        }
      >
        <QuoteForm
          orderId={orderId}
          current={current}
          partsOnly={partsOnly}
          onSuccess={() => {
            close();
            toast.success(
              isCorrection
                ? `Cotización de la orden ${orderNumber} corregida.`
                : `Cotización de la orden ${orderNumber} registrada.`,
            );
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function QuoteForm({
  orderId,
  current,
  partsOnly,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  current: QuoteFormValues | null;
  partsOnly: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [lines, setLines] = useState<Line[]>(() => toLines(current, partsOnly));
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await saveQuoteAction(orderId, previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);

  const values = toValues(lines);
  const validation = quoteSchema.safeParse(values);
  const errors = validation.success
    ? {}
    : fieldErrorsByPathFromZod(validation.error);
  const serverErrors = state && !state.ok ? state.fieldErrors : undefined;
  const total = previewTotal(lines);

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
  function updateLine(index: number, change: (line: Line) => Line) {
    setLines((previous) =>
      previous.map((line, position) =>
        position === index ? change(line) : line,
      ),
    );
  }
  function removeLine(index: number) {
    setLines((previous) =>
      previous.filter((_, position) => position !== index),
    );
  }

  const fieldErrorShown = Object.keys(errors).some((path) => errorFor(path));

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="quote" value={JSON.stringify(values)} />

      {lines.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-fg-muted">
          {QUOTE_WITHOUT_ITEMS}
        </p>
      ) : (
        <ol className="flex flex-col gap-4">
          {lines.map((line, index) => (
            <li
              key={line.key}
              className="flex flex-col gap-4 rounded-xl border border-line p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-fg">
                  {index + 1}.{" "}
                  {line.type === "SERVICE" ? "Servicio" : "Repuesto"}
                </p>
                <IconButton
                  icon="remove"
                  label="Quitar línea"
                  srContext={line.description || `${index + 1}`}
                  tone="danger"
                  disabled={isPending}
                  onClick={() => removeLine(index)}
                />
              </div>
              {line.type === "SERVICE" ? (
                <ServiceFields
                  line={line}
                  index={index}
                  disabled={isPending}
                  errorFor={errorFor}
                  touch={touch}
                  onChange={(next) => updateLine(index, () => next)}
                />
              ) : (
                <PartFields
                  line={line}
                  index={index}
                  disabled={isPending}
                  errorFor={errorFor}
                  touch={touch}
                  onChange={(next) => updateLine(index, () => next)}
                />
              )}
            </li>
          ))}
        </ol>
      )}

      <div className="flex flex-wrap gap-3">
        {partsOnly ? null : (
          <Button
            variant="secondary"
            disabled={isPending || lines.length >= MAX_QUOTE_ITEMS}
            onClick={() =>
              setLines((previous) => [...previous, emptyService()])
            }
          >
            <PlusIcon className="size-4" />
            Agregar servicio
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={isPending || lines.length >= MAX_QUOTE_ITEMS}
          onClick={() => setLines((previous) => [...previous, emptyPart()])}
        >
          <PlusIcon className="size-4" />
          Agregar repuesto
        </Button>
      </div>

      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
        <p className="text-sm text-fg-muted">
          Total (con las opciones recomendadas)
        </p>
        <p
          className="font-mono text-xl font-semibold text-fg"
          aria-live="polite"
        >
          {total === null || lines.length === 0 ? "—" : formatPEN(total)}
        </p>
      </div>

      {state && !state.ok && !fieldErrorShown ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!validation.success}
          pending={isPending}
        >
          {isPending ? "Guardando…" : "Guardar cotización"}
        </Button>
      </div>
    </form>
  );
}

type FieldProps<T extends Line> = {
  line: T;
  index: number;
  disabled: boolean;
  errorFor: (path: string) => string | undefined;
  touch: (path: string) => void;
  onChange: (line: T) => void;
};

function ServiceFields({
  line,
  index,
  disabled,
  errorFor,
  touch,
  onChange,
}: FieldProps<ServiceLine>) {
  const base = `items.${index}`;
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
      <Input
        id={`quote-${line.key}-description`}
        label="Descripción del servicio"
        value={line.description}
        maxLength={200}
        required
        autoComplete="off"
        disabled={disabled}
        error={errorFor(`${base}.description`)}
        onBlur={() => touch(`${base}.description`)}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          onChange({ ...line, description: event.target.value })
        }
      />
      <Input
        id={`quote-${line.key}-price`}
        label="Precio (S/)"
        value={line.price}
        inputMode="decimal"
        maxLength={12}
        required
        autoComplete="off"
        disabled={disabled}
        error={errorFor(`${base}.price`)}
        onBlur={() => touch(`${base}.price`)}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          onChange({ ...line, price: sanitizeMoneyInput(event.target.value) })
        }
      />
    </div>
  );
}

function PartFields({
  line,
  index,
  disabled,
  errorFor,
  touch,
  onChange,
}: FieldProps<PartLine>) {
  const base = `items.${index}`;
  const several = line.options.length > 1;

  function updateOption(position: number, change: Partial<PartOption>) {
    onChange({
      ...line,
      options: line.options.map((option, current) =>
        current === position ? { ...option, ...change } : option,
      ),
    });
  }
  function removeOption(position: number) {
    const options = line.options.filter((_, current) => current !== position);
    // La recomendada sigue siendo la misma opción, o la primera si se quitó.
    const recommendedIndex =
      position === line.recommendedIndex
        ? 0
        : position < line.recommendedIndex
          ? line.recommendedIndex - 1
          : line.recommendedIndex;
    onChange({ ...line, options, recommendedIndex });
  }

  return (
    <div className="flex flex-col gap-4">
      <Input
        id={`quote-${line.key}-description`}
        label="Repuesto"
        value={line.description}
        maxLength={200}
        required
        autoComplete="off"
        disabled={disabled}
        error={errorFor(`${base}.description`)}
        onBlur={() => touch(`${base}.description`)}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          onChange({ ...line, description: event.target.value })
        }
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium text-fg">
          {several ? "Opciones (marca la recomendada)" : "Opción"}
        </legend>
        {line.options.map((option, position) => {
          const optionBase = `${base}.options.${position}`;
          return (
            <div
              key={option.key}
              className="grid items-start gap-3 rounded-lg bg-muted p-3 sm:grid-cols-[1fr_10rem_auto]"
            >
              <Input
                id={`quote-${option.key}-description`}
                label={
                  several
                    ? `Opción ${position + 1} (marca o calidad)`
                    : "Marca o calidad (opcional)"
                }
                value={option.description}
                maxLength={120}
                autoComplete="off"
                disabled={disabled}
                error={errorFor(`${optionBase}.description`)}
                onBlur={() => touch(`${optionBase}.description`)}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  updateOption(position, { description: event.target.value })
                }
              />
              <Input
                id={`quote-${option.key}-price`}
                label="Precio (S/)"
                value={option.price}
                inputMode="decimal"
                maxLength={12}
                required
                autoComplete="off"
                disabled={disabled}
                error={errorFor(`${optionBase}.price`)}
                onBlur={() => touch(`${optionBase}.price`)}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  updateOption(position, {
                    price: sanitizeMoneyInput(event.target.value),
                  })
                }
              />
              {several ? (
                <div className="flex items-center gap-1 sm:mt-6">
                  <Radio
                    name={`quote-${line.key}-recommended`}
                    checked={line.recommendedIndex === position}
                    disabled={disabled}
                    onChange={() =>
                      onChange({ ...line, recommendedIndex: position })
                    }
                  >
                    Recomendada
                  </Radio>
                  <IconButton
                    icon="remove"
                    label="Quitar opción"
                    srContext={option.description || `${position + 1}`}
                    tone="danger"
                    disabled={disabled}
                    onClick={() => removeOption(position)}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
        {errorFor(`${base}.recommendedIndex`) ? (
          <p className="text-sm text-danger">
            {errorFor(`${base}.recommendedIndex`)}
          </p>
        ) : null}
      </fieldset>
      <Button
        variant="ghost"
        className="self-start"
        disabled={disabled || line.options.length >= MAX_PART_OPTIONS}
        onClick={() =>
          onChange({
            ...line,
            options: [
              ...line.options,
              { key: newKey(), description: "", price: "" },
            ],
          })
        }
      >
        <PlusIcon className="size-4" />
        Agregar opción
      </Button>
    </div>
  );
}
