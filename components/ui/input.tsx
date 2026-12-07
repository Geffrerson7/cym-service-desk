import type { ComponentPropsWithRef } from "react";

type InputProps = ComponentPropsWithRef<"input"> & {
  id: string;
  label: string;
  /** Mensaje de error en español; se muestra debajo y se enlaza con aria-describedby. */
  error?: string;
};

export function Input({
  id,
  label,
  error,
  className,
  "aria-describedby": describedBy,
  ...props
}: InputProps) {
  const errorId = `${id}-error`;
  // Une la ayuda que llega por props con el mensaje de error.
  const ariaDescribedBy =
    [describedBy, error ? errorId : undefined].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={ariaDescribedBy}
        className={`min-h-11 rounded-lg border border-line bg-card px-3 text-fg placeholder:text-fg-muted focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:bg-muted aria-invalid:border-danger aria-invalid:focus-visible:border-danger aria-invalid:focus-visible:ring-danger ${className ?? ""}`}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
