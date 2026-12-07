import type { OrderFilters } from "@/lib/schemas/order";

/** Vista de "Mis órdenes" del técnico (HU-14): tablero por defecto o lista. */
export type OrdersView = "tablero" | "lista";

/** ?vista=lista muestra la lista; cualquier otro valor, el tablero. */
export function parseViewParam(
  value: string | string[] | undefined,
): OrdersView {
  return value === "lista" ? "lista" : "tablero";
}

/** Parámetros de la URL del listado (en español) a partir de los filtros. */
export function listQueryParams(
  filters: OrderFilters,
  page: number,
  view?: OrdersView,
): Record<string, string | undefined> {
  return {
    vista: view === "lista" ? "lista" : undefined,
    buscar: filters.query,
    estado: filters.status,
    tipo: filters.type,
    sucursal: filters.branchId,
    envio: filters.shipment,
    cotizacion: filters.quote,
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
  if (source.get("vista") === "lista") kept.set("vista", "lista");
  for (const key of [
    "buscar",
    "estado",
    "tipo",
    "sucursal",
    "envio",
    "cotizacion",
    "pagina",
  ]) {
    const value = source.get(key);
    if (value) kept.set(key, value.slice(0, 80));
  }
  const query = kept.toString();
  return query ? `/ordenes?${query}` : "/ordenes";
}

/** Pestaña "Borradores" de Órdenes (borradores de orden nueva y de reingreso). */
export const DRAFTS_TAB_HREF = "/ordenes?pestana=borradores";

/** Pestaña activa de Órdenes: el listado o los borradores. */
export type OrdersTab = "ordenes" | "borradores";

export function parseOrdersTab(
  value: string | string[] | undefined,
): OrdersTab {
  return value === "borradores" ? "borradores" : "ordenes";
}
