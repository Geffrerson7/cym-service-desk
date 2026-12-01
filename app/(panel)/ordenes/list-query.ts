import type { OrderFilters } from "@/lib/schemas/order";

/** Parámetros de la URL del listado (en español) a partir de los filtros. */
export function listQueryParams(
  filters: OrderFilters,
  page: number,
): Record<string, string | undefined> {
  return {
    buscar: filters.query,
    estado: filters.status,
    tipo: filters.type,
    sucursal: filters.branchId,
    pagina: page > 1 ? String(page) : undefined,
  };
}

/**
 * Enlace "Volver al listado" desde el detalle. Solo conserva los parámetros
 * conocidos del listado: el valor de `volver` viene de la URL y no se confía en él.
 */
export function backToListHref(volver: string | string[] | undefined): string {
  if (typeof volver !== "string") return "/ordenes";
  const source = new URLSearchParams(volver);
  const kept = new URLSearchParams();
  for (const key of ["buscar", "estado", "tipo", "sucursal", "pagina"]) {
    const value = source.get(key);
    if (value) kept.set(key, value.slice(0, 80));
  }
  const query = kept.toString();
  return query ? `/ordenes?${query}` : "/ordenes";
}
