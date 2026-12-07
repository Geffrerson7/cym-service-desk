// Escala del eje vertical de los gráficos de barras: valores "redondos"
// (1, 2, 5 × 10ⁿ) desde 0 hasta un máximo que cubre el dato más alto.

export type ChartScale = {
  /** Tope del eje (el alto completo del gráfico). */
  max: number;
  /** Marcas del eje, de 0 al tope, a intervalos iguales. */
  ticks: number[];
};

/**
 * Escala con a lo sumo `maxTicks` intervalos. `unit` es el paso mínimo (por
 * ejemplo 1 para cantidades enteras, 100 para céntimos que se muestran en
 * soles enteros), para que las marcas nunca tengan decimales.
 */
export function niceScale(
  dataMax: number,
  { maxTicks = 4, unit = 1 }: { maxTicks?: number; unit?: number } = {},
): ChartScale {
  const top = Math.max(dataMax, unit);
  const raw = top / maxTicks / unit;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const nice =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = Math.max(1, Math.round(nice * magnitude)) * unit;
  const max = Math.ceil(top / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= max; value += step) ticks.push(value);
  return { max, ticks };
}
