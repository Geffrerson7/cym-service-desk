import Link from "next/link";

import type { Pagination as PaginationData } from "@/lib/pagination";

type PaginationProps = {
  pagination: PaginationData;
  /** Ruta del listado, por ejemplo "/configuracion/personal". */
  basePath: string;
  /** Filtros actuales que se conservan al cambiar de página. */
  params?: Record<string, string | undefined>;
  /** Nombre de los elementos en plural, para el texto "de 23 sucursales". */
  itemsLabel: string;
};

const LINK =
  "inline-flex min-h-11 items-center gap-1 rounded-lg border border-line bg-card px-3 text-sm font-medium text-fg hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none";
const DISABLED =
  "inline-flex min-h-11 cursor-not-allowed items-center gap-1 rounded-lg border border-line px-3 text-sm font-medium text-fg-muted opacity-60";

function pageHref(
  basePath: string,
  params: Record<string, string | undefined>,
  page: number,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  if (page > 1) query.set("pagina", String(page));
  const search = query.toString();
  return search ? `${basePath}?${search}` : basePath;
}

/** Paginación con enlaces (?pagina=N): funciona sin JavaScript y se puede compartir. */
export function Pagination({
  pagination,
  basePath,
  params = {},
  itemsLabel,
}: PaginationProps) {
  const { page, totalPages, total, from, to } = pagination;
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <nav
      aria-label="Paginación"
      className="flex flex-col items-center justify-between gap-3 sm:flex-row"
    >
      <p className="text-sm text-fg-muted">
        Mostrando{" "}
        <span className="font-mono font-medium text-fg">
          {from}–{to}
        </span>{" "}
        de <span className="font-mono font-medium text-fg">{total}</span>{" "}
        {itemsLabel}
      </p>

      {totalPages > 1 ? (
        <div className="flex items-center gap-2">
          {hasPrevious ? (
            <Link
              href={pageHref(basePath, params, page - 1)}
              className={LINK}
              rel="prev"
            >
              <span aria-hidden="true">←</span> Anterior
            </Link>
          ) : (
            <span aria-disabled="true" className={DISABLED}>
              <span aria-hidden="true">←</span> Anterior
            </span>
          )}
          <span className="px-1 text-sm text-fg-muted" aria-current="page">
            Página <span className="font-mono text-fg">{page}</span> de{" "}
            <span className="font-mono text-fg">{totalPages}</span>
          </span>
          {hasNext ? (
            <Link
              href={pageHref(basePath, params, page + 1)}
              className={LINK}
              rel="next"
            >
              Siguiente <span aria-hidden="true">→</span>
            </Link>
          ) : (
            <span aria-disabled="true" className={DISABLED}>
              Siguiente <span aria-hidden="true">→</span>
            </span>
          )}
        </div>
      ) : null}
    </nav>
  );
}
