import type { SelectHTMLAttributes } from "react";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  id: string;
  label: string;
  /** Mensaje de error en español; se muestra debajo y se enlaza con aria-describedby. */
  error?: string;
};

/*
 * <select> personalizable de CSS (appearance: base-select): en los navegadores
 * que lo soportan, la lista abierta usa los tokens del tema (fondo card, borde
 * line, opciones de 44 px, hover en muted y la elegida en accent-ink con su
 * check). Todo va dentro de @supports: los demás navegadores conservan la
 * lista nativa sin cambios. Sigue siendo un <select> real: funciona sin
 * JavaScript, con el teclado y en formularios GET.
 * Clases completas y literales (Tailwind no detecta clases concatenadas).
 */
const CUSTOM_PICKER = [
  // El control y su lista se suman al renderizado personalizable.
  "supports-[appearance:base-select]:[appearance:base-select]",
  "supports-[appearance:base-select]:[&::picker(select)]:[appearance:base-select]",
  "supports-[appearance:base-select]:cursor-pointer",
  "supports-[appearance:base-select]:items-center",
  // La lista abierta.
  "supports-[appearance:base-select]:[&::picker(select)]:mt-1",
  "supports-[appearance:base-select]:[&::picker(select)]:max-h-72",
  "supports-[appearance:base-select]:[&::picker(select)]:rounded-xl",
  "supports-[appearance:base-select]:[&::picker(select)]:border",
  "supports-[appearance:base-select]:[&::picker(select)]:border-line",
  "supports-[appearance:base-select]:[&::picker(select)]:bg-card",
  "supports-[appearance:base-select]:[&::picker(select)]:p-1",
  "supports-[appearance:base-select]:[&::picker(select)]:text-fg",
  "supports-[appearance:base-select]:[&::picker(select)]:shadow-xl",
  "supports-[appearance:base-select]:[&::picker(select)]:shadow-fg/10",
  // Cada opción: área táctil de 44 px, hover y foco en muted.
  "supports-[appearance:base-select]:[&_option]:min-h-11",
  "supports-[appearance:base-select]:[&_option]:rounded-lg",
  "supports-[appearance:base-select]:[&_option]:px-3",
  "supports-[appearance:base-select]:[&_option]:py-2",
  "supports-[appearance:base-select]:[&_option]:gap-2",
  "supports-[appearance:base-select]:[&_option:hover]:bg-muted",
  "supports-[appearance:base-select]:[&_option:focus-visible]:bg-muted",
  "supports-[appearance:base-select]:[&_option:focus-visible]:outline-none",
  "supports-[appearance:base-select]:[&_option:disabled]:text-fg-muted",
  // La opción elegida y su check.
  "supports-[appearance:base-select]:[&_option:checked]:font-semibold",
  "supports-[appearance:base-select]:[&_option:checked]:text-accent-ink",
  "supports-[appearance:base-select]:[&_option::checkmark]:text-accent-ink",
  // La flecha: en accent-ink y gira al abrir (sin animación si se reduce el movimiento).
  "supports-[appearance:base-select]:[&::picker-icon]:text-accent-ink",
  "supports-[appearance:base-select]:[&::picker-icon]:transition-[rotate]",
  "supports-[appearance:base-select]:[&::picker-icon]:duration-200",
  "supports-[appearance:base-select]:motion-reduce:[&::picker-icon]:transition-none",
  "supports-[appearance:base-select]:[&:open::picker-icon]:rotate-180",
].join(" ");

export function Select({
  id,
  label,
  error,
  className,
  children,
  "aria-describedby": describedBy,
  ...props
}: SelectProps) {
  const errorId = `${id}-error`;
  const ariaDescribedBy =
    [describedBy, error ? errorId : undefined].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={ariaDescribedBy}
        className={`min-h-11 rounded-lg border border-line bg-card px-3 text-fg focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:bg-muted aria-invalid:border-danger aria-invalid:focus-visible:border-danger aria-invalid:focus-visible:ring-danger ${CUSTOM_PICKER} ${className ?? ""}`}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
