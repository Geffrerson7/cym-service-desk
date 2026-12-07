import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { CountUp } from "@/components/count-up";
import { FilterIcon } from "@/components/icons/action-icons";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { buttonClassName } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/ui/form-submit-button";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { getNavigation } from "@/lib/navigation";
import { ROLE_LABELS } from "@/lib/roles";
import { requireUser, type SessionUser } from "@/services/auth";
import {
  type DashboardAccess,
  getDashboardAccess,
  getDashboardPayments,
  getDashboardPending,
  getDashboardStale,
  getDashboardStatuses,
  getDashboardTechnicians,
  getDashboardTrend,
  parseTrendPeriod,
  STALE_DAYS,
  TREND_PERIODS,
  type TrendPeriod,
} from "@/services/dashboard";

import { TrendOrdersChart, TrendPaymentsChart } from "./trend-charts";

export const metadata: Metadata = { title: "Inicio" };

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home searchParams={searchParams} />
    </Suspense>
  );
}

async function Home({
  searchParams,
}: {
  searchParams: PageProps<"/">["searchParams"];
}) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  // HU-12, criterio 1: al iniciar sesión, el técnico ve directamente sus órdenes.
  if (user.role === "TECNICO") redirect("/ordenes");

  // Solo comprueba el rol y la sucursal: los datos se cargan por bloque.
  const access = await getDashboardAccess(
    user,
    typeof params.sucursal === "string" ? params.sucursal : undefined,
  );

  if (!access) {
    return (
      <div className="flex flex-col gap-6">
        <section className="rounded-2xl border border-line bg-card p-6">
          <h1 className="text-2xl font-semibold text-fg">Hola, {user.name}</h1>
          <p className="mt-1 text-fg-muted">
            {ROLE_LABELS[user.role]}
            {user.branchName ? ` · Sucursal ${user.branchName}` : null}
          </p>
        </section>
        <Shortcuts user={user} />
      </div>
    );
  }
  return (
    <GeneralDashboardView
      user={user}
      access={access}
      period={parseTrendPeriod(params.periodo)}
    />
  );
}

// ── Estilo del panel (decisión del cliente: efectos llamativos) ─

/** Tarjeta del panel: se eleva y marca su borde al pasar el cursor. */
const CARD_BASE =
  "rounded-2xl border border-line bg-card transition-[translate,border-color] duration-300 hover:-translate-y-0.5 hover:border-accent-ink motion-reduce:transition-none motion-reduce:hover:translate-y-0";
/** Tarjeta secundaria: entra subiendo y aclarándose (el retraso va por bloque). */
const CARD = `${CARD_BASE} motion-safe:animate-rise-in`;
/**
 * Contenido principal (la cifra del mes): solo se desliza, visible desde el
 * primer pintado, para no retrasar el LCP.
 */
const CARD_MAIN = `${CARD_BASE} motion-safe:animate-slide-in`;

/** Retrasos de la entrada escalonada (clases literales para Tailwind). */
const DELAY = [
  "",
  "motion-safe:[animation-delay:50ms]",
  "motion-safe:[animation-delay:100ms]",
  "motion-safe:[animation-delay:150ms]",
  "motion-safe:[animation-delay:200ms]",
] as const;

/**
 * Panel de inicio: el administrador general y DEMO (HU-36), con filtro por
 * sucursal, y el administrador de sucursal (HU-37), solo con la suya. La
 * cabecera y el filtro salen al instante; cada bloque carga sus datos por
 * separado (con su propio <Suspense> y spinner), así los gráficos, que son lo
 * más pesado, no frenan al resto.
 */
function GeneralDashboardView({
  user,
  access,
  period,
}: {
  user: SessionUser;
  access: DashboardAccess;
  period: TrendPeriod;
}) {
  const { branchName } = access;
  // Al cambiar de sucursal o de período, el bloque vuelve a mostrar su spinner.
  const branchKey = access.branchId ?? "todas";

  return (
    <div className="flex flex-col gap-6">
      {/* Cabecera con la Señal de la marca dibujándose. */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-linear-to-br from-card to-muted p-6 motion-safe:animate-slide-in sm:p-8">
        <SignalLine className="pointer-events-none absolute -right-6 bottom-4 h-20 w-72 opacity-70 sm:h-28 sm:w-md" />
        <div className="relative flex flex-col gap-1">
          <p className="text-sm font-medium tracking-widest text-accent-ink uppercase">
            {branchName ?? "Todas las sucursales"}
          </p>
          <h1 className="font-display text-3xl font-semibold text-fg sm:text-4xl">
            Hola, {user.name}
          </h1>
          <p className="text-fg-muted">{ROLE_LABELS[user.role]}</p>
        </div>
      </section>

      {/* Solo el administrador general (y DEMO) elige la sucursal. */}
      {access.canChooseBranch ? (
        <Form
          action="/"
          // Se vuelve a montar al cambiar el filtro: el campo toma el valor de la URL.
          key={branchKey}
          className={`flex flex-col gap-3 rounded-xl border border-line bg-card p-4 motion-safe:animate-rise-in sm:flex-row sm:items-end ${DELAY[1]}`}
        >
          {/* Cambiar de sucursal conserva el período de los gráficos. */}
          {period !== "8s" ? (
            <input type="hidden" name="periodo" value={period} />
          ) : null}
          <div className="sm:w-72">
            <Select
              id="sucursal"
              name="sucursal"
              label="Sucursal"
              defaultValue={access.branchId ?? ""}
            >
              <option value="">Todas las sucursales</option>
              {access.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2">
            <FormSubmitButton pendingLabel="Cargando…">
              <FilterIcon className="size-4" />
              Ver
            </FormSubmitButton>
            {access.branchId ? (
              <Link
                href={period === "8s" ? "/" : `/?periodo=${period}`}
                className={buttonClassName("ghost")}
              >
                Ver todas
              </Link>
            ) : null}
          </div>
        </Form>
      ) : null}

      <Suspense
        key={`cobrado-${branchKey}`}
        fallback={
          <BlockLoading label="Cargando lo cobrado…" className="min-h-64" />
        }
      >
        <PaymentsBlock access={access} />
      </Suspense>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Suspense
            key={`pendientes-${branchKey}`}
            fallback={
              <BlockLoading label="Cargando lo pendiente…" className="h-full" />
            }
          >
            <PendingBlock access={access} />
          </Suspense>
        </div>
        <div className="lg:col-span-7">
          <Suspense
            key={`estados-${branchKey}`}
            fallback={
              <BlockLoading
                label="Cargando las órdenes por estado…"
                className="h-full"
              />
            }
          >
            <StatusesBlock access={access} />
          </Suspense>
        </div>
      </div>

      <Suspense
        key={`estancadas-${branchKey}`}
        fallback={<BlockLoading label="Buscando órdenes sin moverse…" />}
      >
        <StaleBlock access={access} />
      </Suspense>

      {/* HU-37, criterio 3: la carga de cada técnico de la sucursal. */}
      {access.branchId ? (
        <Suspense
          key={`tecnicos-${branchKey}`}
          fallback={<BlockLoading label="Cargando la carga de los técnicos…" />}
        >
          <TechniciansBlock access={access} />
        </Suspense>
      ) : null}

      <section
        aria-labelledby="graficos-titulo"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle id="graficos-titulo">Evolución</SectionTitle>
          <PeriodSwitch
            active={period}
            branchId={access.canChooseBranch ? access.branchId : null}
          />
        </div>
        <Suspense
          key={`evolucion-${branchKey}-${period}`}
          fallback={
            <div className="grid gap-6 lg:grid-cols-2">
              <BlockLoading
                label="Cargando el gráfico de órdenes…"
                className="h-80"
              />
              <BlockLoading
                label="Cargando el gráfico de cobros…"
                className="h-80"
              />
            </div>
          }
        >
          <TrendBlock access={access} period={period} />
        </Suspense>
      </section>
    </div>
  );
}

// ── Bloques (cada uno carga sus propios datos) ─────────────────

/** Cobrado (criterio 3): la cifra del mes como protagonista. */
async function PaymentsBlock({ access }: { access: DashboardAccess }) {
  const payments = await getDashboardPayments(access);
  const methodMax = Math.max(1, ...payments.byMethod.map((row) => row.cents));
  return (
    <section
      aria-labelledby="cobrado-titulo"
      className="grid gap-4 lg:grid-cols-12"
    >
      <div
        className={`flex flex-col gap-6 p-6 sm:p-8 lg:col-span-7 ${CARD_MAIN}`}
      >
        <div className="flex flex-col gap-2">
          <h2
            id="cobrado-titulo"
            className="text-sm font-medium tracking-widest text-fg-muted uppercase"
          >
            Cobrado este mes
          </h2>
          <CountUp
            value={payments.monthCents}
            format="pen"
            className="font-display text-4xl font-semibold text-fg sm:text-6xl"
          />
        </div>
        {payments.byMethod.length === 0 ? (
          <p className="text-sm text-fg-muted">
            Todavía no hay cobros este mes.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {payments.byMethod.map((row, index) => (
              <li key={row.label} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="text-fg">{row.label}</span>
                  <CountUp
                    value={row.cents}
                    format="pen"
                    delayMs={200 + index * 80}
                    className="font-mono text-fg"
                  />
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full origin-left rounded-full bg-chart-1 motion-safe:animate-bar-grow-x"
                    // Ancho y retraso según el monto (valores dinámicos).
                    style={{
                      width: `${(row.cents / methodMax) * 100}%`,
                      animationDelay: `${300 + index * 80}ms`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
        <div className={`flex flex-col gap-1 p-6 ${CARD} ${DELAY[1]}`}>
          <p className="text-sm font-medium tracking-widest text-fg-muted uppercase">
            Hoy
          </p>
          <CountUp
            value={payments.todayCents}
            format="pen"
            className="font-display text-3xl font-semibold text-fg"
          />
        </div>
        <div className={`flex flex-col gap-1 p-6 ${CARD} ${DELAY[2]}`}>
          <p className="text-sm font-medium tracking-widest text-fg-muted uppercase">
            Esta semana
          </p>
          <CountUp
            value={payments.weekCents}
            format="pen"
            className="font-display text-3xl font-semibold text-fg"
          />
        </div>
        {/* El administrador de sucursal solo ve la suya (HU-37, criterio 5). */}
        {access.canChooseBranch ? (
          <div
            className={`flex flex-col gap-2 p-6 sm:col-span-2 lg:col-span-1 ${CARD} ${DELAY[3]}`}
          >
            <p className="text-sm font-medium tracking-widest text-fg-muted uppercase">
              Este mes, por sucursal
            </p>
            {payments.byBranch.length === 0 ? (
              <p className="text-sm text-fg-muted">Sin cobros todavía.</p>
            ) : (
              <dl className="flex flex-col divide-y divide-line">
                {payments.byBranch.map((row) => (
                  <div
                    key={row.name}
                    className="flex items-baseline justify-between gap-4 py-2"
                  >
                    <dt className="text-fg">{row.name}</dt>
                    <dd className="font-mono text-fg">
                      <CountUp value={row.cents} format="pen" />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Carga de cada técnico activo de la sucursal (HU-37, criterio 3). */
async function TechniciansBlock({ access }: { access: DashboardAccess }) {
  const technicians = await getDashboardTechnicians(access);
  if (!technicians) return null;
  const max = Math.max(1, ...technicians.map((row) => row.activeOrders));
  return (
    <section
      aria-labelledby="tecnicos-titulo"
      className={`flex flex-col gap-4 p-6 ${CARD}`}
    >
      <SectionTitle id="tecnicos-titulo">Carga de los técnicos</SectionTitle>
      {technicians.length === 0 ? (
        <EmptyBox>No hay técnicos activos en esta sucursal.</EmptyBox>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {technicians.map((technician, index) => (
            <li key={technician.id}>
              <Link
                href={`/tecnicos/${technician.id}`}
                className="flex min-h-11 flex-col gap-3 rounded-xl border border-line p-4 transition-colors hover:border-accent-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex items-start justify-between gap-4">
                  <span className="flex flex-col">
                    <span className="font-medium text-fg">
                      {technician.name}
                    </span>
                    <span className="text-sm text-fg-muted">
                      {technician.priorityOrders > 0
                        ? `${technician.priorityOrders} con prioridad`
                        : "Sin reingresos con prioridad"}
                    </span>
                  </span>
                  <span className="text-right">
                    <CountUp
                      value={technician.activeOrders}
                      delayMs={300 + index * 60}
                      className="block font-display text-2xl font-semibold text-fg"
                    />
                    <span className="text-xs text-fg-muted">activas</span>
                  </span>
                </span>
                <span className="h-1 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full origin-left rounded-full bg-chart-1 motion-safe:animate-bar-grow-x"
                    style={{
                      width: `${(technician.activeOrders / max) * 100}%`,
                      animationDelay: `${350 + index * 60}ms`,
                    }}
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Por hacer (criterio 2): cifras grandes que llevan al listado filtrado. */
async function PendingBlock({ access }: { access: DashboardAccess }) {
  const pending = await getDashboardPending(access);
  return (
    <section
      aria-labelledby="pendientes-titulo"
      className={`flex h-full flex-col gap-4 p-6 ${CARD}`}
    >
      <SectionTitle id="pendientes-titulo">Por hacer</SectionTitle>
      <ul className="grid grid-cols-2 gap-3">
        {pending.map((item, index) => (
          <li key={item.label}>
            <Link
              href={item.href}
              className="group flex h-full min-h-11 flex-col gap-1 rounded-xl border border-line p-4 transition-colors hover:border-accent-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <CountUp
                value={item.count}
                delayMs={300 + index * 60}
                className={`font-display text-3xl font-semibold ${item.count > 0 ? "text-fg" : "text-fg-muted"}`}
              />
              <span className="text-sm text-fg-muted group-hover:text-fg">
                {item.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Órdenes activas por estado (criterio 1), con su proporción. */
async function StatusesBlock({ access }: { access: DashboardAccess }) {
  const statuses = await getDashboardStatuses(access);
  const statusMax = Math.max(1, ...statuses.map((row) => row.count));
  return (
    <section
      aria-labelledby="estados-titulo"
      className={`flex h-full flex-col gap-4 p-6 ${CARD} ${DELAY[1]}`}
    >
      <SectionTitle id="estados-titulo">
        Órdenes activas por estado
      </SectionTitle>
      {statuses.length === 0 ? (
        <EmptyBox>No hay órdenes activas.</EmptyBox>
      ) : (
        <ul className="flex flex-col gap-1">
          {statuses.map((item, index) => (
            <li key={item.status}>
              <Link
                href={item.href}
                className="flex min-h-11 flex-col gap-2 rounded-lg px-3 py-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex items-center justify-between gap-4">
                  <OrderStatusBadge status={item.status} />
                  <CountUp
                    value={item.count}
                    delayMs={300 + index * 60}
                    className="font-mono text-lg font-semibold text-fg"
                  />
                </span>
                <span className="h-1 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full origin-left rounded-full bg-chart-1 motion-safe:animate-bar-grow-x"
                    style={{
                      width: `${(item.count / statusMax) * 100}%`,
                      animationDelay: `${350 + index * 60}ms`,
                    }}
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Órdenes sin cambiar de estado hace más de STALE_DAYS (criterio 2). */
async function StaleBlock({ access }: { access: DashboardAccess }) {
  const stale = await getDashboardStale(access);
  return (
    <section
      aria-labelledby="estancadas-titulo"
      className={`flex flex-col gap-4 p-6 ${CARD}`}
    >
      <SectionTitle id="estancadas-titulo">
        Sin cambiar de estado hace más de {STALE_DAYS} días
        {stale.total > 0 ? ` (${stale.total})` : ""}
      </SectionTitle>
      {stale.orders.length === 0 ? (
        <EmptyBox>
          Ninguna orden lleva más de {STALE_DAYS} días sin moverse.
        </EmptyBox>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {stale.orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/ordenes/${order.id}`}
                className="flex min-h-11 items-center justify-between gap-4 rounded-xl border border-line px-4 py-3 transition-colors hover:border-accent-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex flex-col">
                  <span className="font-mono font-medium text-fg">
                    {order.number}
                  </span>
                  <span className="text-sm text-fg-muted">
                    {order.statusLabel} · {order.branchName}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-display text-2xl font-semibold text-fg">
                    {order.days}
                  </span>
                  <span className="text-xs text-fg-muted">días</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Evolución (criterio 4): el bloque más pesado, por eso carga aparte. */
async function TrendBlock({
  access,
  period,
}: {
  access: DashboardAccess;
  period: TrendPeriod;
}) {
  const trend = await getDashboardTrend(access, period);
  return (
    <div className="grid gap-6 motion-safe:animate-rise-in lg:grid-cols-2">
      <TrendOrdersChart trend={trend} />
      <TrendPaymentsChart trend={trend} />
    </div>
  );
}

/**
 * Lugar de un bloque mientras llegan sus datos: el esqueleto con un spinner y
 * el texto de lo que se carga (que es lo que leen los lectores de pantalla).
 */
function BlockLoading({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={`flex min-h-40 items-center justify-center gap-2 rounded-2xl border border-line bg-card p-6 text-sm text-fg-muted ${className ?? ""}`}
    >
      <Spinner className="size-5 text-accent-ink" />
      {label}
    </div>
  );
}

/**
 * Línea "Señal" de la marca: un pulso de diagnóstico que termina en el check
 * y se dibuja al cargar (mismo trazo y animación que el logo). Decorativa.
 */
function SignalLine({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 80"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M0 50 H110 L124 50 L136 14 L152 70 L166 32 L178 50 H232 L248 64 L284 22"
        pathLength={1}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-accent-ink motion-safe:animate-logo-draw motion-safe:[animation-delay:300ms] motion-safe:[stroke-dasharray:1] motion-safe:[stroke-dashoffset:1]"
      />
    </svg>
  );
}

const PERIOD_LABELS: Record<TrendPeriod, string> = {
  "7d": "7 días",
  "8s": "8 semanas",
  "12m": "12 meses",
};

/**
 * Período de los dos gráficos: enlaces que conservan la sucursal. La opción
 * activa usa el relleno de acento (pestaña activa del sistema de diseño).
 */
function PeriodSwitch({
  active,
  branchId,
}: {
  active: TrendPeriod;
  branchId: string | null;
}) {
  return (
    <nav aria-label="Período de los gráficos">
      <ul className="flex gap-1 rounded-lg border border-line bg-card p-1">
        {TREND_PERIODS.map((period) => {
          const query = new URLSearchParams();
          if (branchId) query.set("sucursal", branchId);
          if (period !== "8s") query.set("periodo", period);
          const href = query.size > 0 ? `/?${query.toString()}` : "/";
          const selected = period === active;
          return (
            <li key={period}>
              <Link
                href={href}
                scroll={false}
                aria-current={selected ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                  selected
                    ? "bg-accent text-accent-fg"
                    : "text-fg-muted hover:bg-muted hover:text-fg"
                }`}
              >
                {PERIOD_LABELS[period]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="text-sm font-medium tracking-widest text-fg-muted uppercase"
    >
      {children}
    </h2>
  );
}

function EmptyBox({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-fg-muted">
      {children}
    </p>
  );
}

/** Accesos rápidos: los demás administradores, hasta su propio panel (HU-37). */
function Shortcuts({ user }: { user: SessionUser }) {
  const shortcuts = getNavigation(user.role).filter(
    (item) => item.href !== "/",
  );
  return (
    <section aria-labelledby="shortcuts-title">
      <h2
        id="shortcuts-title"
        className="mb-3 text-sm font-medium text-fg-muted"
      >
        Accesos rápidos
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shortcuts.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="flex min-h-11 items-center rounded-xl border border-line bg-card px-4 py-4 font-medium text-fg hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-32 animate-pulse rounded-3xl bg-muted" />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="h-56 animate-pulse rounded-2xl bg-muted lg:col-span-7" />
        <div className="h-56 animate-pulse rounded-2xl bg-muted lg:col-span-5" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl bg-muted" />
        <div className="h-64 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  );
}
