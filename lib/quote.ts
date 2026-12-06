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
