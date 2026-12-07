// Dinero en céntimos enteros para calcular sin errores de redondeo.
// En la base se guarda como Decimal(10, 2); en pantalla como "S/ 1,234.50".

const MONEY_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;

const penFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

/**
 * Convierte un monto en texto ("1234.50") a céntimos (123450).
 * Devuelve null si es negativo, tiene más de 2 decimales o no es un número.
 */
export function parseMoneyToCents(value: string): number | null {
  const match = MONEY_PATTERN.exec(value.trim());
  if (!match) return null;
  const soles = Number(match[1]);
  const cents = Number((match[2] ?? "").padEnd(2, "0"));
  const total = soles * 100 + cents;
  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Limpia lo que se escribe en un campo de precio: solo dígitos y un punto
 * decimal con hasta 2 decimales ("S/ 12,5x" → "12.5"). La coma cuenta como
 * punto decimal. El esquema Zod vuelve a validar el monto en el servidor.
 */
export function sanitizeMoneyInput(value: string): string {
  const cleaned = value.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const dot = cleaned.indexOf(".");
  if (dot === -1) return cleaned;
  const decimals = cleaned
    .slice(dot + 1)
    .replace(/\./g, "")
    .slice(0, 2);
  return `${cleaned.slice(0, dot)}.${decimals}`;
}

/** Texto para una columna Decimal(10, 2): 123450 → "1234.50". */
export function centsToDecimalString(cents: number): string {
  assertCents(cents);
  const soles = Math.trunc(cents / 100);
  const rest = String(cents % 100).padStart(2, "0");
  return `${soles}.${rest}`;
}

/** Mayor monto que cabe en una columna Decimal(10, 2): 99,999,999.99. */
export const MAX_DECIMAL_CENTS = 9_999_999_999;

/**
 * Columna Decimal(10, 2) leída de la base (Prisma.Decimal) → céntimos.
 * Recibe cualquier valor con toFixed para no importar Prisma fuera de su capa.
 */
export function decimalToCents(value: { toFixed(digits: number): string }) {
  const cents = parseMoneyToCents(value.toFixed(2));
  if (cents === null) {
    throw new RangeError("Monto inválido en la base (se espera no negativo).");
  }
  return cents;
}

/** Formato de moneda de Perú: 123450 → "S/ 1,234.50". */
export function formatPEN(cents: number): string {
  assertCents(cents);
  return penFormatter.format(cents / 100);
}

const wholePenFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  maximumFractionDigits: 0,
});

/**
 * Soles redondeados, sin decimales, para los ejes de los gráficos:
 * 120000 → "S/ 1,200". Los montos que se cobran usan siempre `formatPEN`.
 */
export function formatPENWhole(cents: number): string {
  assertCents(cents);
  return wholePenFormatter.format(cents / 100);
}

/** Lanza un error si el valor no son céntimos enteros y no negativos. */
export function assertCents(cents: number): void {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new RangeError(
      `Monto inválido: ${cents} (se esperan céntimos enteros no negativos).`,
    );
  }
}
