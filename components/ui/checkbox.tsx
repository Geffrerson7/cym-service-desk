import type { InputHTMLAttributes, ReactNode } from "react";

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  children: ReactNode;
};

/** Casilla nativa con su texto; toda la fila es clicable (mínimo 44 px de alto). */
export function Checkbox({ children, className, ...props }: CheckboxProps) {
  return (
    <label
      className={`inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-fg has-disabled:cursor-not-allowed has-disabled:opacity-60 ${className ?? ""}`}
    >
      <input
        type="checkbox"
        className="size-5 shrink-0 rounded accent-accent-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
        {...props}
      />
      {children}
    </label>
  );
}
