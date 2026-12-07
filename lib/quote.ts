// Cálculos puros de la cotización (HU-26), compartidos por el servidor y el
// formulario. Montos en céntimos enteros (ver lib/money.ts).

import { assertCents } from "@/lib/money";

type PricedOption = { priceCents: number; isRecommended: boolean };

/** Precio con el que cuenta una línea: el de su opción recomendada. */
export function linePriceCents(options: readonly PricedOption[]): number {
  const chosen =
    options.length === 1
      ? options[0]
      : options.find((option) => option.isRecommended);
  if (!chosen) {
    throw new RangeError("La línea no tiene una opción recomendada.");
  }
  assertCents(chosen.priceCents);
  return chosen.priceCents;
}

/**
 * Total de la cotización (HU-26, criterio 3): servicios más, en cada
 * repuesto, la opción recomendada.
 */
export function quoteTotalCents(
  items: readonly { options: readonly PricedOption[] }[],
): number {
  return items.reduce((total, item) => total + linePriceCents(item.options), 0);
}

type ChoosableOption = PricedOption & { id: string };

/**
 * Total con las opciones que eligió el cliente (HU-27, criterio 2). En cada
 * repuesto con varias opciones cuenta la elegida; si aún no eligió, la
 * recomendada. Los servicios y las líneas de una sola opción no cambian.
 */
export function quoteTotalWithChoices(
  items: readonly { options: readonly ChoosableOption[] }[],
  chosenOptionIds: ReadonlySet<string>,
): number {
  return items.reduce((total, item) => {
    const chosen =
      item.options.length > 1
        ? item.options.find((option) => chosenOptionIds.has(option.id))
        : undefined;
    if (!chosen) return total + linePriceCents(item.options);
    assertCents(chosen.priceCents);
    return total + chosen.priceCents;
  }, 0);
}

type QuoteResponseValue = "PENDING" | "APPROVED" | "REJECTED";

/**
 * Estado de la cotización en la hoja imprimible, en lenguaje sencillo:
 * "Pendiente de aprobación", "Aprobada el 07/12/2026" o "Rechazada el …".
 */
export function describeQuoteResponse(
  response: QuoteResponseValue,
  respondedOn: string | null,
): string {
  if (response === "PENDING") return "Pendiente de aprobación";
  const label = response === "APPROVED" ? "Aprobada" : "Rechazada";
  return respondedOn ? `${label} el ${respondedOn}` : label;
}
