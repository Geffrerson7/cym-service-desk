import type { InputHTMLAttributes, ReactNode } from "react";

type RadioProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  children: ReactNode;
};

/** Opción de un grupo de radio con su texto; toda la fila es clicable (mínimo 44 px). */
export function Radio({ children, className, ...props }: RadioProps) {
  return (
    <label
      className={`inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-fg has-disabled:cursor-not-allowed has-disabled:opacity-60 ${className ?? ""}`}
    >
      <input
        type="radio"
        className="size-5 shrink-0 accent-accent-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
        {...props}
      />
      {children}
    </label>
  );
}
