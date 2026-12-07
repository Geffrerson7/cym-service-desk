// Única puerta para calcular fechas de negocio.
// Se guarda en UTC y se calcula y muestra en America/Lima (Vercel corre en UTC).

export const BUSINESS_TIME_ZONE = "America/Lima";

/** Fecha calendario sin hora, con formato AAAA-MM-DD. */
export type PlainDate = string;

const PLAIN_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const limaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function parts(date: PlainDate): { year: number; month: number; day: number } {
  const match = PLAIN_DATE_PATTERN.exec(date);
  if (!match || !isPlainDate(date)) {
    throw new RangeError(`Fecha inválida: "${date}" (se espera AAAA-MM-DD).`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function fromUtcMs(ms: number): PlainDate {
  return new Date(ms).toISOString().slice(0, 10);
}

function toUtcMs(date: PlainDate): number {
  const { year, month, day } = parts(date);
  return Date.UTC(year, month - 1, day);
}

/** true si el texto es una fecha real con formato AAAA-MM-DD. */
export function isPlainDate(value: string): boolean {
  const match = PLAIN_DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [match[1], match[2], match[3]].map(Number);
  const ms = Date.UTC(year, month - 1, day);
  return fromUtcMs(ms) === value;
}

/** Día calendario en Lima de un instante (por ejemplo, `receivedAt`). */
export function toLimaPlainDate(instant: Date): PlainDate {
  return limaDateFormatter.format(instant);
}

/** Hoy en Lima. */
export function todayInLima(): PlainDate {
  return toLimaPlainDate(new Date());
}

/**
 * Suma meses a una fecha calendario. Si el mes destino es más corto,
 * ajusta al último día (31/01 + 1 mes = 28/02 o 29/02).
 */
export function addMonths(date: PlainDate, months: number): PlainDate {
  if (!Number.isInteger(months)) {
    throw new RangeError("La cantidad de meses debe ser un número entero.");
  }
  const { year, month, day } = parts(date);
  const targetMonthIndex = month - 1 + months;
  const lastDayOfTarget = new Date(
    Date.UTC(year, targetMonthIndex + 1, 0),
  ).getUTCDate();
  return fromUtcMs(
    Date.UTC(year, targetMonthIndex, Math.min(day, lastDayOfTarget)),
  );
}

/** Suma días calendario. */
export function addDays(date: PlainDate, days: number): PlainDate {
  if (!Number.isInteger(days)) {
    throw new RangeError("La cantidad de días debe ser un número entero.");
  }
  return fromUtcMs(toUtcMs(date) + days * MS_PER_DAY);
}

/** Días calendario de `from` a `to` (negativo si `to` es anterior). */
export function daysBetween(from: PlainDate, to: PlainDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / MS_PER_DAY);
}

/** Lee una columna `@db.Date` (Prisma la entrega como medianoche UTC). */
export function dbDateToPlainDate(value: Date): PlainDate {
  return value.toISOString().slice(0, 10);
}

/** Valor para guardar una fecha calendario en una columna `@db.Date`. */
export function plainDateToDbDate(date: PlainDate): Date {
  return new Date(toUtcMs(date));
}

const limaDateTimeFormatter = new Intl.DateTimeFormat("es-PE", {
  timeZone: BUSINESS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const limaShortDateFormatter = new Intl.DateTimeFormat("es-PE", {
  timeZone: BUSINESS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Fecha y hora en Lima para mostrar: "01/12/2026, 18:30". */
export function formatLimaDateTime(instant: Date): string {
  return limaDateTimeFormatter.format(instant);
}

/** Solo la fecha en Lima para mostrar: "01/12/2026". */
export function formatLimaDate(instant: Date): string {
  return limaShortDateFormatter.format(instant);
}

/** Fecha calendario (AAAA-MM-DD) para mostrar: "10/01/2027". */
export function formatPlainDate(date: PlainDate): string {
  const { year, month, day } = parts(date);
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

/**
 * Lo que se escribe en un campo de fecha, ordenado como dd/mm/aaaa: solo
 * dígitos (hasta 8) y las barras se agregan solas ("1506" → "15/06").
 */
export function formatTypedDate(text: string): string {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * dd/mm/aaaa completo → AAAA-MM-DD, el formato que validan los esquemas
 * (que también detectan una fecha imposible como 31/02). "" si está incompleto.
 */
export function typedDateToPlain(text: string): string {
  const digits = text.replace(/\D/g, "");
  if (digits.length !== 8) return "";
  return `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
}

/** AAAA-MM-DD → dd/mm/aaaa para el campo; "" si no es una fecha válida. */
export function plainDateToTyped(date: string): string {
  return isPlainDate(date) ? formatPlainDate(date) : "";
}

/**
 * Instante en que empieza un día calendario en Lima (00:00, UTC−5). Perú no
 * usa horario de verano, así que el desfase es fijo. Para filtrar `receivedAt`.
 */
export function startOfLimaDay(date: PlainDate): Date {
  return new Date(toUtcMs(date) + 5 * 60 * 60 * 1000);
}
