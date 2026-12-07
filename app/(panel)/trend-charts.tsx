import type { ReactNode } from "react";

import { type ChartScale, niceScale } from "@/lib/chart-scale";
import { formatPEN, formatPENWhole } from "@/lib/money";
import type {
  DashboardTrend,
  TechnicianFinished,
  TrendPeriod,
} from "@/services/dashboard";

type Trend = DashboardTrend;

/** Lo mínimo de un tramo para dibujarlo: su etiqueta corta y la larga. */
type BucketBase = { label: string; longLabel: string };

/** Cómo se nombra cada tramo según el período de los gráficos. */
const PERIOD_TEXT: Record<
  TrendPeriod,
  { unit: string; range: string; column: string }
> = {
  "7d": { unit: "día", range: "en los últimos 7 días", column: "Día" },
  "8s": {
    unit: "semana",
    range: "en las últimas 8 semanas (desde el lunes)",
    column: "Semana",
  },
  "12m": { unit: "mes", range: "en los últimos 12 meses", column: "Mes" },
};

// Clases completas y literales por cantidad de columnas (7, 8 o 12 tramos).
const COLUMNS: Record<TrendPeriod, string> = {
  "7d": "grid-cols-7 gap-2 sm:gap-3",
  "8s": "grid-cols-8 gap-2 sm:gap-3",
  "12m": "grid-cols-12 gap-1 sm:gap-2",
};

/** Alto del área de barras: igual a `h-40` (160 px) del contenedor. */
const PLOT_HEIGHT_PX = 160;

/**
 * Órdenes ingresadas y entregadas por día, semana o mes (HU-36, criterio 4). Dos series
 * en barras agrupadas con leyenda; el valor de cada barra aparece al pasar el
 * cursor y en la tabla. Un solo eje: los montos van en otro gráfico.
 */
export function TrendOrdersChart({ trend }: { trend: Trend }) {
  const text = PERIOD_TEXT[trend.period];
  const scale = niceScale(
    Math.max(...trend.buckets.flatMap((b) => [b.received, b.delivered])),
  );
  return (
    <ChartCard
      title={`Órdenes por ${text.unit}`}
      description={`Ingresadas y entregadas ${text.range}.`}
      legend={
        <>
          <LegendItem swatch="bg-chart-1">Ingresadas</LegendItem>
          <LegendItem swatch="bg-chart-2">Entregadas</LegendItem>
        </>
      }
      scale={scale}
      formatTick={String}
      trend={trend}
      bars={(bucket, index) => (
        <>
          <Bar
            index={index}
            value={bucket.received}
            max={scale.max}
            color="bg-chart-1"
            label={`${bucket.label}: ${bucket.received} ingresadas`}
          />
          <Bar
            index={index}
            value={bucket.delivered}
            max={scale.max}
            color="bg-chart-2"
            label={`${bucket.label}: ${bucket.delivered} entregadas`}
          />
        </>
      )}
      table={
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-fg-muted">
              <th scope="col" className="py-1 font-medium">
                {text.column}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Ingresadas
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Entregadas
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {trend.buckets.map((bucket) => (
              <tr key={bucket.longLabel}>
                <td className="py-1 text-fg">{bucket.longLabel}</td>
                <td className="py-1 text-right font-mono text-fg">
                  {bucket.received}
                </td>
                <td className="py-1 text-right font-mono text-fg">
                  {bucket.delivered}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}

/** Monto cobrado por día, semana o mes (HU-36, criterio 4): una serie, en soles. */
export function TrendPaymentsChart({ trend }: { trend: Trend }) {
  const text = PERIOD_TEXT[trend.period];
  // Marcas en soles enteros (pasos de 100 céntimos).
  const scale = niceScale(Math.max(...trend.buckets.map((b) => b.paidCents)), {
    unit: 100,
  });
  return (
    <ChartCard
      title={`Cobrado por ${text.unit}`}
      description={`Según la fecha del cobro, ${text.range}.`}
      legend={null}
      scale={scale}
      formatTick={formatPENWhole}
      trend={trend}
      bars={(bucket, index) => (
        <Bar
          index={index}
          value={bucket.paidCents}
          max={scale.max}
          color="bg-chart-1"
          label={`${bucket.label}: ${formatPEN(bucket.paidCents)}`}
        />
      )}
      table={
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-fg-muted">
              <th scope="col" className="py-1 font-medium">
                {text.column}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Cobrado
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {trend.buckets.map((bucket) => (
              <tr key={bucket.longLabel}>
                <td className="py-1 text-fg">{bucket.longLabel}</td>
                <td className="py-1 text-right font-mono text-fg">
                  {formatPEN(bucket.paidCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}

/**
 * Órdenes que terminó el técnico por día, semana o mes (HU-38, criterio 3):
 * una sola serie y sin montos.
 */
export function TrendFinishedChart({
  trend,
}: {
  trend: TechnicianFinished["trend"];
}) {
  const text = PERIOD_TEXT[trend.period];
  const scale = niceScale(Math.max(...trend.buckets.map((b) => b.finished)));
  return (
    <ChartCard
      title={`Órdenes terminadas por ${text.unit}`}
      description={`Las que pasaste a “Listo para entrega” ${text.range}.`}
      legend={null}
      scale={scale}
      formatTick={String}
      trend={trend}
      bars={(bucket, index) => (
        <Bar
          index={index}
          value={bucket.finished}
          max={scale.max}
          color="bg-chart-1"
          label={`${bucket.label}: ${bucket.finished} terminadas`}
        />
      )}
      table={
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-fg-muted">
              <th scope="col" className="py-1 font-medium">
                {text.column}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Terminadas
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {trend.buckets.map((bucket) => (
              <tr key={bucket.longLabel}>
                <td className="py-1 text-fg">{bucket.longLabel}</td>
                <td className="py-1 text-right font-mono text-fg">
                  {bucket.finished}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}

function ChartCard<B extends BucketBase>({
  title,
  description,
  legend,
  scale,
  formatTick,
  trend,
  bars,
  table,
}: {
  title: string;
  description: string;
  legend: ReactNode;
  /** Eje vertical: el tope y las marcas, en las unidades del dato. */
  scale: ChartScale;
  formatTick: (value: number) => string;
  trend: { period: TrendPeriod; buckets: B[] };
  bars: (bucket: B, index: number) => ReactNode;
  table: ReactNode;
}) {
  return (
    <figure className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
      <figcaption className="flex flex-col gap-1">
        <span className="text-base font-semibold text-fg">{title}</span>
        <span className="text-sm text-fg-muted">{description}</span>
      </figcaption>
      {legend ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-muted">
          {legend}
        </ul>
      ) : null}
      {/* El gráfico es visual; la tabla de abajo da los mismos datos. */}
      <div
        aria-hidden="true"
        className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1"
      >
        {/* Eje vertical: el ancho lo da la marca más larga, invisible. */}
        <div className="relative h-40">
          <span className="invisible block font-mono text-xs">
            {formatTick(scale.max)}
          </span>
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 font-mono text-xs text-fg-muted"
              // Posición dinámica de cada marca (excepción permitida a style={{}}).
              style={{ bottom: `${(tick / scale.max) * 100}%` }}
            >
              {formatTick(tick)}
            </span>
          ))}
        </div>
        <div className="relative h-40">
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className={`absolute inset-x-0 border-t border-line ${tick === 0 ? "" : "border-dashed"}`}
              style={{ bottom: `${(tick / scale.max) * 100}%` }}
            />
          ))}
          <div className={`absolute inset-0 grid ${COLUMNS[trend.period]}`}>
            {trend.buckets.map((bucket, index) => (
              <div
                key={bucket.longLabel}
                className="flex items-end justify-center gap-0.5"
              >
                {bars(bucket, index)}
              </div>
            ))}
          </div>
        </div>
        <span />
        <div className={`grid ${COLUMNS[trend.period]}`}>
          {trend.buckets.map((bucket) => (
            <p
              key={bucket.longLabel}
              className="truncate text-center font-mono text-xs text-fg-muted"
            >
              {bucket.label}
            </p>
          ))}
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer rounded font-medium text-accent-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          Ver como tabla
        </summary>
        <div className="mt-3">{table}</div>
      </details>
    </figure>
  );
}

function Bar({
  index,
  value,
  max,
  color,
  label,
}: {
  /** Posición del tramo: las barras crecen de izquierda a derecha. */
  index: number;
  value: number;
  max: number;
  color: "bg-chart-1" | "bg-chart-2";
  label: string;
}) {
  // En píxeles sobre el alto fijo del área: un porcentaje no tiene una altura
  // definida en la que apoyarse dentro de la columna y la barra quedaría en 0.
  const height =
    value > 0 ? Math.max(Math.round((value / max) * PLOT_HEIGHT_PX), 3) : 0;
  return (
    // La zona que reacciona al cursor es toda la columna, más grande que la barra.
    <div className="group relative flex w-full max-w-5 flex-col justify-end self-stretch">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-md bg-fg px-2 py-1 text-xs font-medium whitespace-nowrap text-surface opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none"
      >
        {label}
      </span>
      <div
        className={`w-full origin-bottom rounded-t transition-opacity motion-safe:animate-bar-grow ${color} ${value === 0 ? "opacity-0" : "group-hover:opacity-80"}`}
        // Alto y retraso dinámicos según el valor y la posición (excepción
        // permitida a style={{}}).
        style={{
          height: `${height}px`,
          animationDelay: `${500 + index * 60}ms`,
        }}
      />
    </div>
  );
}

function LegendItem({
  swatch,
  children,
}: {
  swatch: "bg-chart-1" | "bg-chart-2";
  children: ReactNode;
}) {
  return (
    <li className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={`size-3 rounded-sm ${swatch}`} />
      {children}
    </li>
  );
}
