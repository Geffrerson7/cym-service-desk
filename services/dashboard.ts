// Panel de inicio (HU-36): el trabajo pendiente, lo cobrado y su evolución.
// Decisión del cliente posterior a docs/: incluye montos y tendencias aunque
// los reportes figuran fuera del alcance del MVP.

import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import {
  addDays,
  addMonths,
  formatPlainDate,
  type PlainDate,
  startOfLimaDay,
  toLimaPlainDate,
} from "@/lib/dates";
import { decimalToCents } from "@/lib/money";
import { PAYMENT_METHOD_LABELS, QUOTE_FILTER_LABELS } from "@/lib/order-labels";
import { orderStatusLabel } from "@/lib/order-status";
import type { OrderFilters } from "@/lib/schemas/order";
import * as branchRepository from "@/repositories/branch-repository";
import * as dashboardRepository from "@/repositories/dashboard-repository";
import * as orderRepository from "@/repositories/order-repository";
import type { SessionUser } from "@/services/auth";
import { FINAL_STATUS_LIST } from "@/services/order-state-machine";

/** Una orden está estancada si lleva más de estos días sin cambiar de estado. */
export const STALE_DAYS = 3;
/** Órdenes estancadas que se listan (las más antiguas primero). */
const STALE_LIST_SIZE = 10;

const DAY_MS = 24 * 60 * 60 * 1000;

// ── Períodos en hora de Lima (funciones puras) ─────────────────

export type DashboardPeriods = {
  today: PlainDate;
  /** Lunes de la semana actual. */
  weekStart: PlainDate;
  /** Primer día del mes actual. */
  monthStart: PlainDate;
};

function weekdayFromMonday(date: PlainDate): number {
  // 0 = lunes … 6 = domingo.
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** Hoy, la semana (desde el lunes) y el mes de las tarjetas de cobro. */
export function dashboardPeriods(today: PlainDate): DashboardPeriods {
  return {
    today,
    weekStart: addDays(today, -weekdayFromMonday(today)),
    monthStart: `${today.slice(0, 8)}01`,
  };
}

/**
 * Período de los gráficos (`?periodo=` en la URL): los últimos 7 días (por
 * día), las últimas 8 semanas (por semana, la de la HU-36) o los últimos 12
 * meses (por mes).
 */
export const TREND_PERIODS = ["7d", "8s", "12m"] as const;
export type TrendPeriod = (typeof TREND_PERIODS)[number];
export const DEFAULT_TREND_PERIOD: TrendPeriod = "8s";

export function parseTrendPeriod(value: unknown): TrendPeriod {
  return TREND_PERIODS.find((period) => period === value) ?? "8s";
}

export type TrendBucket = {
  /** Primer día del tramo (incluido) y el siguiente al último (excluido). */
  start: PlainDate;
  end: PlainDate;
  /** Etiqueta corta del eje ("07/12", "dic") y larga ("Semana del 07/12/2026"). */
  label: string;
  longLabel: string;
};

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** Tramos del gráfico, del más antiguo al actual, en días de Lima. */
export function trendBuckets(
  today: PlainDate,
  period: TrendPeriod,
): TrendBucket[] {
  if (period === "7d") {
    return Array.from({ length: 7 }, (_, index) => {
      const start = addDays(today, index - 6);
      return {
        start,
        end: addDays(start, 1),
        label: formatPlainDate(start).slice(0, 5),
        longLabel: formatPlainDate(start),
      };
    });
  }
  if (period === "12m") {
    const monthStart = `${today.slice(0, 8)}01`;
    return Array.from({ length: 12 }, (_, index) => {
      const start = addMonths(monthStart, index - 11);
      const name = MONTHS[Number(start.slice(5, 7)) - 1];
      return {
        start,
        end: addMonths(start, 1),
        label: name.slice(0, 3),
        longLabel: `${name} de ${start.slice(0, 4)}`,
      };
    });
  }
  const weekStart = addDays(today, -weekdayFromMonday(today));
  return Array.from({ length: 8 }, (_, index) => {
    const start = addDays(weekStart, (index - 7) * 7);
    return {
      start,
      end: addDays(start, 7),
      label: formatPlainDate(start).slice(0, 5),
      longLabel: `Semana del ${formatPlainDate(start)}`,
    };
  });
}

/** Posición del tramo al que pertenece un día; -1 si queda fuera. */
export function bucketIndex(
  date: PlainDate,
  buckets: readonly TrendBucket[],
): number {
  return buckets.findIndex(
    (bucket) => date >= bucket.start && date < bucket.end,
  );
}

// ── Panel del administrador general ────────────────────────────

export type DashboardLink = { label: string; count: number; href: string };

/**
 * Acceso al panel ya comprobado: solo lo crea `getDashboardAccess`, después
 * de verificar el rol y que la sucursal elegida exista. Cada bloque del panel
 * se carga por separado (con su propio <Suspense>) a partir de este acceso.
 */
export type DashboardAccess = {
  readonly branchId: string | null;
  /** Nombre de la sucursal del panel; null = todas las sucursales. */
  readonly branchName: string | null;
  readonly scope: dashboardRepository.DashboardScope;
  /** Puede elegir la sucursal (administrador general y DEMO). */
  readonly canChooseBranch: boolean;
  /** Sucursales del filtro (vacío si no puede elegir). */
  readonly branches: { id: string; name: string }[];
};

/**
 * Acceso al panel de inicio:
 * - Administrador general (HU-36): todas las sucursales, con filtro opcional
 *   por sucursal. DEMO lo ve igual (solo lectura, con los datos ficticios).
 * - Administrador de sucursal (HU-37): siempre y solo su sucursal; la
 *   sucursal que llegue en la URL se ignora (criterio 5).
 * null para los demás roles.
 */
export async function getDashboardAccess(
  user: SessionUser,
  requestedBranchId: string | undefined,
): Promise<DashboardAccess | null> {
  if (user.role === "ADMIN_SUCURSAL") {
    if (!user.branchId) return null;
    return {
      branchId: user.branchId,
      branchName: user.branchName,
      scope: { branchId: user.branchId },
      canChooseBranch: false,
      branches: [],
    };
  }
  if (user.role !== "ADMIN_GENERAL" && user.role !== "DEMO") return null;
  const branchOptions = await branchRepository.listBranchOptions();
  const branch = branchOptions.find(
    (option) => option.id === requestedBranchId,
  );
  return {
    branchId: branch?.id ?? null,
    branchName: branch?.name ?? null,
    scope: branch ? { branchId: branch.id } : {},
    canChooseBranch: true,
    branches: branchOptions.map(({ id, name }) => ({ id, name })),
  };
}

/** Sucursal que se agrega a los enlaces al listado (solo si se eligió una). */
function linkBranch(access: DashboardAccess): string | null {
  return access.canChooseBranch ? access.branchId : null;
}

function ordersHref(
  params: Record<string, string>,
  branchId: string | null,
): string {
  const query = new URLSearchParams(params);
  if (branchId) query.set("sucursal", branchId);
  return `/ordenes?${query.toString()}`;
}

// ── Cobrado (criterio 3) ───────────────────────────────────────

export type DashboardPayments = {
  todayCents: number;
  weekCents: number;
  monthCents: number;
  /** Del mes, por método y por sucursal donde se cobró. */
  byMethod: { label: string; cents: number }[];
  byBranch: { name: string; cents: number }[];
};

/** Lo cobrado hoy, en la semana y en el mes, según la fecha del cobro en Lima. */
export async function getDashboardPayments(
  access: DashboardAccess,
  now: Date = new Date(),
): Promise<DashboardPayments> {
  const periods = dashboardPeriods(toLimaPlainDate(now));
  // La semana puede empezar en el mes anterior.
  const since = startOfLimaDay(
    periods.weekStart < periods.monthStart
      ? periods.weekStart
      : periods.monthStart,
  );
  const payments = await dashboardRepository.findPaymentsSince(
    access.scope,
    since,
  );

  let todayCents = 0;
  let weekCents = 0;
  let monthCents = 0;
  const byMethod = new Map<PaymentMethod | null, number>();
  const byBranch = new Map<string, { name: string; cents: number }>();
  for (const payment of payments) {
    if (!payment.paidAt || payment.paidAmount === null) continue;
    const cents = decimalToCents(payment.paidAmount);
    const day = toLimaPlainDate(payment.paidAt);
    if (day === periods.today) todayCents += cents;
    if (day >= periods.weekStart) weekCents += cents;
    if (day < periods.monthStart) continue;
    monthCents += cents;
    byMethod.set(
      payment.paymentMethod,
      (byMethod.get(payment.paymentMethod) ?? 0) + cents,
    );
    if (payment.paidBranch) {
      const entry = byBranch.get(payment.paidBranch.id) ?? {
        name: payment.paidBranch.name,
        cents: 0,
      };
      entry.cents += cents;
      byBranch.set(payment.paidBranch.id, entry);
    }
  }

  return {
    todayCents,
    weekCents,
    monthCents,
    byMethod: [...byMethod.entries()]
      .map(([method, cents]) => ({
        label: method ? PAYMENT_METHOD_LABELS[method] : "Sin método",
        cents,
      }))
      .sort((a, b) => b.cents - a.cents),
    byBranch: [...byBranch.values()].sort((a, b) => b.cents - a.cents),
  };
}

// ── Por hacer y estados (criterios 1 y 2) ──────────────────────

const PENDING_FILTERS: readonly [
  string,
  Partial<OrderFilters>,
  Record<string, string>,
][] = [
  [
    "Cotizaciones por registrar",
    { quote: "por-registrar" },
    { cotizacion: "por-registrar" },
  ],
  [
    "Envíos a la marca por registrar",
    { shipment: "por-enviar" },
    { envio: "por-enviar" },
  ],
  [
    QUOTE_FILTER_LABELS["esperando-cliente"],
    { quote: "esperando-cliente" },
    { cotizacion: "esperando-cliente" },
  ],
  [
    "Listas para recojo (servicio técnico)",
    { status: "LISTO_PARA_ENTREGA" },
    { estado: "LISTO_PARA_ENTREGA" },
  ],
  [
    "Listas para recojo (garantía)",
    { status: "LISTO_ENTREGA_GARANTIA" },
    { estado: "LISTO_ENTREGA_GARANTIA" },
  ],
];

/** Acciones pendientes, cada una con el enlace al listado ya filtrado. */
export async function getDashboardPending(
  access: DashboardAccess,
): Promise<DashboardLink[]> {
  const counts = await Promise.all(
    PENDING_FILTERS.map(([, filters]) =>
      orderRepository.countOrders(access.scope, filters),
    ),
  );
  return PENDING_FILTERS.map(([label, , params], index) => ({
    label,
    count: counts[index],
    href: ordersHref(params, linkBranch(access)),
  }));
}

/** Órdenes activas por estado (solo estados con órdenes), de mayor a menor. */
export async function getDashboardStatuses(
  access: DashboardAccess,
): Promise<(DashboardLink & { status: OrderStatus })[]> {
  const rows = await dashboardRepository.countActiveByStatus(
    access.scope,
    FINAL_STATUS_LIST,
  );
  return rows
    .filter((row) => row._count._all > 0)
    .map((row) => ({
      status: row.status,
      label: orderStatusLabel(row.status),
      count: row._count._all,
      href: ordersHref({ estado: row.status }, linkBranch(access)),
    }))
    .sort((a, b) => b.count - a.count);
}

// ── Estancadas (criterio 2) ────────────────────────────────────

export type DashboardStale = {
  total: number;
  orders: {
    id: string;
    number: string;
    statusLabel: string;
    branchName: string;
    days: number;
  }[];
};

/**
 * Órdenes con más de STALE_DAYS sin cambiar de estado (desde su último cambio
 * o, si no tuvo, desde el ingreso), de la más antigua a la más reciente.
 */
export async function getDashboardStale(
  access: DashboardAccess,
  now: Date = new Date(),
): Promise<DashboardStale> {
  const active = await dashboardRepository.findActiveWithLastStatusChange(
    access.scope,
    FINAL_STATUS_LIST,
  );
  const stale = active
    .map((order) => {
      const lastChange = order.events[0]?.createdAt ?? order.receivedAt;
      return {
        id: order.id,
        number: order.number,
        statusLabel: orderStatusLabel(order.status),
        branchName: order.branch.name,
        elapsedMs: now.getTime() - lastChange.getTime(),
      };
    })
    .filter((order) => order.elapsedMs > STALE_DAYS * DAY_MS)
    .sort((a, b) => b.elapsedMs - a.elapsedMs);
  return {
    total: stale.length,
    orders: stale.slice(0, STALE_LIST_SIZE).map((order) => ({
      id: order.id,
      number: order.number,
      statusLabel: order.statusLabel,
      branchName: order.branchName,
      days: Math.floor(order.elapsedMs / DAY_MS),
    })),
  };
}

// ── Evolución (criterio 4) ─────────────────────────────────────

export type DashboardTrend = {
  period: TrendPeriod;
  buckets: {
    label: string;
    longLabel: string;
    received: number;
    delivered: number;
    paidCents: number;
  }[];
};

/**
 * Ingresadas, entregadas y cobrado en cada tramo del período (8 semanas por
 * defecto): es el bloque más pesado, por eso se carga aparte.
 */
export async function getDashboardTrend(
  access: DashboardAccess,
  period: TrendPeriod = DEFAULT_TREND_PERIOD,
  now: Date = new Date(),
): Promise<DashboardTrend> {
  const buckets = trendBuckets(toLimaPlainDate(now), period);
  const since = startOfLimaDay(buckets[0].start);
  const [received, delivered, payments] = await Promise.all([
    dashboardRepository.findReceivedSince(access.scope, since),
    dashboardRepository.findDeliveredSince(access.scope, since),
    dashboardRepository.findPaymentsSince(access.scope, since),
  ]);

  const totals = buckets.map(() => ({
    received: 0,
    delivered: 0,
    paidCents: 0,
  }));
  for (const order of received) {
    const bucket = bucketIndex(toLimaPlainDate(order.receivedAt), buckets);
    if (bucket >= 0) totals[bucket].received += 1;
  }
  for (const order of delivered) {
    if (!order.deliveredAt) continue;
    const bucket = bucketIndex(toLimaPlainDate(order.deliveredAt), buckets);
    if (bucket >= 0) totals[bucket].delivered += 1;
  }
  for (const payment of payments) {
    if (!payment.paidAt || payment.paidAmount === null) continue;
    const bucket = bucketIndex(toLimaPlainDate(payment.paidAt), buckets);
    if (bucket >= 0) {
      totals[bucket].paidCents += decimalToCents(payment.paidAmount);
    }
  }

  return {
    period,
    buckets: buckets.map((bucket, index) => ({
      label: bucket.label,
      longLabel: bucket.longLabel,
      ...totals[index],
    })),
  };
}

// ── Carga de los técnicos (HU-37, criterio 3) ─────────────────

export type DashboardTechnicianLoad = {
  id: string;
  name: string;
  /** Órdenes activas asignadas. */
  activeOrders: number;
  /** De ellas, reingresos por garantía de servicio con prioridad. */
  priorityOrders: number;
}[];

/**
 * Técnicos activos de la sucursal del panel con su carga, del más cargado al
 * menos. null si el panel no está en una sucursal (todas las sucursales).
 */
export async function getDashboardTechnicians(
  access: DashboardAccess,
): Promise<DashboardTechnicianLoad | null> {
  if (!access.branchId) return null;
  const technicians = await dashboardRepository.listTechnicianLoad(
    access.branchId,
    FINAL_STATUS_LIST,
  );
  return technicians.sort(
    (a, b) =>
      b.activeOrders - a.activeOrders || a.name.localeCompare(b.name, "es"),
  );
}
