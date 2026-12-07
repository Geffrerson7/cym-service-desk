"use client";

import { type FocusEvent, useRef, useState } from "react";

import { CalendarIcon } from "@/components/icons/action-icons";
import {
  formatTypedDate,
  isPlainDate,
  plainDateToTyped,
  typedDateToPlain,
} from "@/lib/dates";

type DateInputProps = {
  id: string;
  /** Nombre del campo en el formulario: envía la fecha como AAAA-MM-DD. */
  name: string;
  label: string;
  /** Controlado: fecha AAAA-MM-DD ("" si no hay). */
  value?: string;
  /** No controlado (por ejemplo, un filtro GET): fecha inicial AAAA-MM-DD. */
  defaultValue?: string;
  /** Recibe la fecha AAAA-MM-DD, o "" mientras esté incompleta. */
  onValueChange?: (date: string) => void;
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
  /** Límites del calendario (AAAA-MM-DD); el esquema valida igual. */
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  "aria-describedby"?: string;
};

/**
 * Campo de fecha siempre en dd/mm/aaaa. El <input type="date"> nativo toma el
 * formato del idioma del navegador (en inglés sale mm/dd/aaaa) y no se puede
 * cambiar, así que aquí se escribe en texto (las barras se agregan solas) y
 * el botón abre el calendario nativo. Al formulario siempre llega AAAA-MM-DD,
 * el formato que validan los esquemas y el servidor.
 */
export function DateInput({
  id,
  name,
  label,
  value,
  defaultValue = "",
  onValueChange,
  onBlur,
  min,
  max,
  required,
  disabled,
  error,
  "aria-describedby": describedBy,
}: DateInputProps) {
  const controlled = value !== undefined;
  const [text, setText] = useState(() =>
    plainDateToTyped(controlled ? value : defaultValue),
  );
  // Si el valor cambia desde fuera (por ejemplo, al reiniciar el formulario),
  // el texto se actualiza durante el render, sin un efecto.
  const [lastValue, setLastValue] = useState(value);
  if (controlled && value !== lastValue) {
    setLastValue(value);
    if (value !== typedDateToPlain(text)) setText(plainDateToTyped(value));
  }

  const picker = useRef<HTMLInputElement>(null);
  const date = typedDateToPlain(text);
  const errorId = `${id}-error`;
  const ariaDescribedBy =
    [describedBy, error ? errorId : undefined].filter(Boolean).join(" ") ||
    undefined;

  function change(nextText: string) {
    setText(nextText);
    onValueChange?.(typedDateToPlain(nextText));
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          maxLength={10}
          value={text}
          onChange={(event) => change(formatTypedDate(event.target.value))}
          onBlur={onBlur}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={ariaDescribedBy}
          className="min-h-11 w-full rounded-lg border border-line bg-card pr-12 pl-3 font-mono text-fg placeholder:font-sans placeholder:text-fg-muted focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:bg-muted aria-invalid:border-danger aria-invalid:focus-visible:border-danger aria-invalid:focus-visible:ring-danger"
        />
        <button
          type="button"
          aria-label={`Elegir ${label.toLowerCase()} en el calendario`}
          disabled={disabled}
          onClick={() => picker.current?.showPicker()}
          className="absolute inset-y-0 right-0 inline-flex w-11 cursor-pointer items-center justify-center rounded-r-lg text-fg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CalendarIcon className="size-5" />
        </button>
        {/* Calendario nativo, solo para elegir con el mouse o el dedo. */}
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={isPlainDate(date) ? date : ""}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(event) => change(plainDateToTyped(event.target.value))}
          className="pointer-events-none absolute right-0 bottom-0 size-px opacity-0"
        />
      </div>
      {/* Lo que se envía con el formulario. */}
      <input type="hidden" name={name} value={date} />
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
