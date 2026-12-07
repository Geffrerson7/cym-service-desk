import type { ComponentPropsWithRef } from "react";

type TextareaProps = ComponentPropsWithRef<"textarea"> & {
  id: string;
  label: string;
  /** Mensaje de error en español; se muestra debajo y se enlaza con aria-describedby. */
  error?: string;
};

export function Textarea({
  id,
  label,
  error,
  className,
  rows = 3,
  "aria-describedby": describedBy,
  ...props
}: TextareaProps) {
  const errorId = `${id}-error`;
  const ariaDescribedBy =
    [describedBy, error ? errorId : undefined].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={ariaDescribedBy}
        className={`min-h-11 rounded-lg border border-line bg-card px-3 py-2 text-fg placeholder:text-fg-muted focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:bg-muted aria-invalid:border-danger aria-invalid:focus-visible:border-danger aria-invalid:focus-visible:ring-danger ${className ?? ""}`}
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
