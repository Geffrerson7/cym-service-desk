"use client";

import { Button } from "@/components/ui/button";

export default function TrackingError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <section
      role="alert"
      className="rounded-2xl border border-line bg-card p-6 text-center"
    >
      <h1 className="text-lg font-semibold text-fg">
        No pudimos cargar la consulta
      </h1>
      <p className="mt-1 text-sm text-fg-muted">
        Ocurrió un error inesperado. Inténtalo de nuevo.
      </p>
      <Button className="mt-4" variant="secondary" onClick={() => retry()}>
        Reintentar
      </Button>
    </section>
  );
}
