import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FilterIcon, XIcon } from "@/components/icons/action-icons";
import { OrderPriorityTag } from "@/components/order-priority-tag";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { NoAccess } from "@/components/panel/no-access";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClassName } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/ui/form-submit-button";
import { DateInput } from "@/components/ui/date-input";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { TableLoading } from "@/components/ui/table-loading";
import { HOME_CRUMB } from "@/lib/breadcrumbs";
import { formatLimaDate, todayInLima } from "@/lib/dates";
import { formatActiveOrders } from "@/lib/order-labels";
import { ORDER_STATUS_LIST, orderStatusLabel } from "@/lib/order-status";
import { parsePageParam } from "@/lib/pagination";
import {
  type TechnicianOrderFilters,
  technicianOrderFiltersSchema,
} from "@/lib/schemas/technician";
import { requireUser, type SessionUser } from "@/services/auth";
import { isActiveStatus } from "@/services/order-state-machine";
import {
  getTechnicianWorkload,
  listTechnicianOrders,
} from "@/services/technicians";

export const metadata: Metadata = { title: "Órdenes del técnico" };

/** Solo los estados activos: el técnico no tiene órdenes entregadas aquí. */
const ACTIVE_STATUSES = ORDER_STATUS_LIST.filter(isActiveStatus);

export default function TechnicianPage({
  params,
  searchParams,
}: PageProps<"/tecnicos/[id]">) {
  return (
    <Suspense fallback={<TechnicianSkeleton />}>
      <Technician params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Technician({
  params,
  searchParams,
}: {
  params: PageProps<"/tecnicos/[id]">["params"];
  searchParams: PageProps<"/tecnicos/[id]">["searchParams"];
}) {
  const [{ id }, query, user] = await Promise.all([
    params,
    searchParams,
    requireUser(),
  ]);
  // Volver al listado con el mismo filtro de sucursal.
  const branchFilter =
    typeof query.sucursal === "string" && query.sucursal
      ? query.sucursal
      : undefined;
  const backHref = branchFilter
    ? `/tecnicos?sucursal=${encodeURIComponent(branchFilter)}`
    : "/tecnicos";
  // Filtros en la URL (?estado=…&desde=…&hasta=…); valores inválidos se ignoran.
  const filters = technicianOrderFiltersSchema.parse({
    status: query.estado,
    from: query.desde,
    to: query.hasta,
  });
  const page = parsePageParam(query.pagina);

  const result = await getTechnicianWorkload(user, id);
  if (result.status === "not_found") notFound();
  if (result.status === "forbidden") {
    return (
      <div className="flex flex-col gap-4">
        <Breadcrumbs
          items={[
            HOME_CRUMB,
            { label: "Técnicos", href: backHref },
            { label: "Técnico" },
          ]}
        />
        <BackLink href={backHref} />
        <NoAccess message="No tienes acceso a este técnico." />
      </div>
    );
  }
  const { technician } = result;
  const basePath = `/tecnicos/${technician.id}`;
  const isFiltered = Boolean(filters.status || filters.from || filters.to);
  const today = todayInLima();

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          HOME_CRUMB,
          { label: "Técnicos", href: backHref },
          { label: technician.name },
        ]}
      />
      <BackLink href={backHref} />

      <header className="flex flex-col gap-1 rounded-2xl border border-line bg-card p-5">
        <h1 className="text-2xl font-semibold text-fg">{technician.name}</h1>
        <p className="text-sm text-fg-muted">
          Técnico{technician.branchName ? ` · ${technician.branchName}` : ""}
          {technician.isActive ? "" : " · Cuenta desactivada"}
        </p>
        <p className="font-medium text-fg">
          {formatActiveOrders(technician.activeOrders)}
        </p>
      </header>

      {technician.activeOrders > 0 ? (
        // <Form> de next/form: filtra sin recargar la página y muestra el
        // spinner en el botón mientras llegan los resultados.
        <Form
          // key: al cambiar los filtros (por ejemplo, con "Limpiar") el
          // formulario se vuelve a montar y toma los valores de la URL.
          key={JSON.stringify(filters)}
          action={basePath}
          className="grid gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-3 sm:items-end lg:grid-cols-[2fr_1fr_1fr_auto]"
        >
          {branchFilter ? (
            <input type="hidden" name="sucursal" value={branchFilter} />
          ) : null}
          <Select
            id="estado"
            name="estado"
            label="Estado"
            defaultValue={filters.status ?? ""}
          >
            <option value="">Todos</option>
            {ACTIVE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {orderStatusLabel(status)}
              </option>
            ))}
          </Select>
          <DateInput
            id="desde"
            name="desde"
            label="Ingreso desde"
            defaultValue={filters.from ?? ""}
            max={today}
          />
          <DateInput
            id="hasta"
            name="hasta"
            label="Ingreso hasta"
            defaultValue={filters.to ?? ""}
            max={today}
          />
          <div className="flex gap-2 sm:col-span-3 lg:col-span-1">
            <FormSubmitButton pendingLabel="Filtrando…">
              <FilterIcon className="size-4" />
              Filtrar
            </FormSubmitButton>
            {isFiltered ? (
              <Link
                href={
                  branchFilter
                    ? `${basePath}?sucursal=${encodeURIComponent(branchFilter)}`
                    : basePath
                }
                className={buttonClassName("ghost")}
              >
                <XIcon className="size-4" />
                Limpiar
              </Link>
            ) : null}
          </div>
        </Form>
      ) : null}

      {/* La key cambia con los filtros y la página: mientras llegan los nuevos
          resultados se muestra el spinner en lugar de la tabla anterior. */}
      <Suspense
        key={JSON.stringify({ ...filters, page })}
        fallback={<TableLoading label="Cargando órdenes…" />}
      >
        <TechnicianOrders
          user={user}
          technicianId={technician.id}
          filters={filters}
          page={page}
          isFiltered={isFiltered}
          basePath={basePath}
          branchFilter={branchFilter}
        />
      </Suspense>
    </div>
  );
}

async function TechnicianOrders({
  user,
  technicianId,
  filters,
  page,
  isFiltered,
  basePath,
  branchFilter,
}: {
  user: SessionUser;
  technicianId: string;
  filters: TechnicianOrderFilters;
  page: number;
  isFiltered: boolean;
  basePath: string;
  branchFilter: string | undefined;
}) {
  const result = await listTechnicianOrders(user, technicianId, filters, page);
  if (!result) return <NoAccess message="No tienes acceso a este técnico." />;
  const orders = result.items;

  if (orders.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-card p-6 text-center">
        <p className="font-medium text-fg">
          {isFiltered
            ? "No hay órdenes activas con esos filtros."
            : "No tiene órdenes activas en este momento."}
        </p>
      </section>
    );
  }

  return (
    <>
      <div className="hidden md:block">
        <Table>
          <THead>
            <tr>
              <Th>N.° de orden</Th>
              <Th>Equipo</Th>
              <Th>Estado</Th>
              <Th>Ingreso</Th>
            </tr>
          </THead>
          <TBody>
            {orders.map((order) => (
              <tr key={order.id} className="hover:bg-muted">
                <Td>
                  <Link
                    href={`/ordenes/${order.id}`}
                    className="rounded font-mono font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
                  >
                    {order.number}
                  </Link>
                  {order.isPriority ? (
                    <span className="ml-2">
                      <OrderPriorityTag />
                    </span>
                  ) : null}
                </Td>
                <Td>{order.equipment}</Td>
                <Td>
                  <OrderStatusBadge status={order.status} />
                </Td>
                <Td className="whitespace-nowrap text-fg-muted">
                  {formatLimaDate(order.receivedAt)}
                </Td>
              </tr>
            ))}
          </TBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {orders.map((order) => (
          <li key={order.id}>
            <Link
              href={`/ordenes/${order.id}`}
              className="flex flex-col gap-1 rounded-xl border border-line bg-card p-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-mono font-medium text-accent-ink">
                  {order.number}
                  {order.isPriority ? (
                    <span className="ml-2">
                      <OrderPriorityTag />
                    </span>
                  ) : null}
                </span>
                <OrderStatusBadge status={order.status} />
              </span>
              <span className="text-sm text-fg">{order.equipment}</span>
              <span className="text-sm text-fg-muted">
                Ingresó el {formatLimaDate(order.receivedAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <Pagination
        pagination={result.pagination}
        basePath={basePath}
        // Conserva los filtros y el de sucursal (para "Volver a técnicos").
        params={{
          sucursal: branchFilter,
          estado: filters.status,
          desde: filters.from,
          hasta: filters.to,
        }}
        itemsLabel="órdenes activas"
      />
    </>
  );
}

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="hidden min-h-11 w-fit items-center gap-1 rounded-lg text-sm font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none md:inline-flex"
    >
      <span aria-hidden="true">←</span> Volver a técnicos
    </Link>
  );
}

function TechnicianSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-11 w-40 animate-pulse rounded bg-muted" />
      <div className="h-28 animate-pulse rounded-2xl bg-muted" />
      <div className="h-20 animate-pulse rounded-xl bg-muted" />
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
