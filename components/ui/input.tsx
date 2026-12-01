import type { InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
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
        className={`min-h-11 rounded-lg border border-line bg-card px-3 text-fg placeholder:text-fg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none disabled:bg-muted aria-invalid:border-danger ${className ?? ""}`}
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
