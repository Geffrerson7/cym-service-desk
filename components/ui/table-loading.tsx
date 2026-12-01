import { Spinner } from "./spinner";

/**
 * Lugar de una tabla mientras se cargan resultados filtrados o de otra página.
 * Se usa como fallback de un <Suspense> con key por filtro y página.
 */
export function TableLoading({ label }: { label: string }) {
  return (
    <section
      role="status"
      className="flex min-h-48 items-center justify-center gap-2 rounded-xl border border-line bg-card p-6 text-sm text-fg-muted"
    >
      <Spinner className="size-5" />
      {label}
    </section>
  );
}
