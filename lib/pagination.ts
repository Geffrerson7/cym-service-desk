/** Filas por página en los listados de la zona privada. */
export const PAGE_SIZE = 10;

/** Número de página desde la URL (?pagina=N). Cualquier valor inválido es la página 1. */
export function parsePageParam(value: string | string[] | undefined): number {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 1;
  const page = Number(value);
  return page >= 1 ? page : 1;
}

export type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  /** Filas a saltar en la consulta. */
  skip: number;
  /** Rango mostrado ("11–20 de 23"); 0 si no hay resultados. */
  from: number;
  to: number;
};

/** Ajusta la página al rango válido (si no existe, la última) y calcula el rango. */
export function paginate({
  total,
  page,
  pageSize,
}: {
  total: number;
  page: number;
  pageSize: number;
}): Pagination {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const skip = (current - 1) * pageSize;
  return {
    page: current,
    pageSize,
    total,
    totalPages,
    skip,
    from: total === 0 ? 0 : skip + 1,
    to: Math.min(skip + pageSize, total),
  };
}

export type Paginated<T> = { items: T[]; pagination: Pagination };
