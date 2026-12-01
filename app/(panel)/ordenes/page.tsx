import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";

import { OrderPriorityTag } from "@/components/order-priority-tag";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { NoAccess } from "@/components/panel/no-access";
import { buttonClassName } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/ui/form-submit-button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { TableLoading } from "@/components/ui/table-loading";
import { formatLimaDate } from "@/lib/dates";
import { ORDER_TYPE_LABELS } from "@/lib/order-labels";
import { ORDER_STATUS_LIST, orderStatusLabel } from "@/lib/order-status";
import { parsePageParam } from "@/lib/pagination";
import { type OrderFilters, orderFiltersSchema } from "@/lib/schemas/order";
import { requireUser, type SessionUser } from "@/services/auth";
import { listBranchOptions } from "@/services/branches";
import {
  getOrderFormOptions,
  listOrders,
  type OrderListItem,
} from "@/services/orders";

import { NewOrderButton } from "./new-order-button";
import { listQueryParams } from "./list-query";

export const metadata: Metadata = { title: "Órdenes" };

export default function OrdersPage({ searchParams }: PageProps<"/ordenes">) {
  return (
    <Suspense fallback={<OrdersSkeleton />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({
  searchParams,
}: {
  searchParams: PageProps<"/ordenes">["searchParams"];
}) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  // Filtros en la URL (?buscar=…&estado=…&tipo=…&sucursal=…); valores inválidos se ignoran.
  const filters = orderFiltersSchema.parse({
    query: params.buscar,
    status: params.estado,
    type: params.tipo,
    branchId: params.sucursal,
  });
  const page = parsePageParam(params.pagina);
  const [formOptions, branches] = await Promise.all([
    getOrderFormOptions(user),
    listBranchOptions(user),
  ]);

  const isTechnician = user.role === "TECNICO";
  const isFiltered = Boolean(
    filters.query || filters.status || filters.type || filters.branchId,
  );
  // Cambia con cada búsqueda, filtro o página: muestra el spinner de la tabla.
  const resultsKey = JSON.stringify({ ...filters, page });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-fg">
          {isTechnician ? "Mis órdenes" : "Órdenes"}
        </h1>
        {formOptions ? (
          <NewOrderButton
            options={formOptions}
            disabled={
              user.role === "DEMO" ||
              formOptions.equipmentTypes.length === 0 ||
              formOptions.branches?.length === 0
            }
          />
        ) : null}
      </div>

      {formOptions?.branches?.length === 0 ? (
        <section className="rounded-2xl border border-line bg-card p-6 text-center">
          <p className="font-medium text-fg">No hay sucursales activas.</p>
          <p className="text-sm text-fg-muted">
            Cada orden pertenece a una sucursal. Crea o reactiva una sucursal
            primero.
          </p>
        </section>
      ) : null}

      {/* <Form> de next/form: busca sin recargar la página y permite mostrar
          el spinner en el botón mientras llegan los resultados. */}
      <Form
        // key: al cambiar los filtros (por ejemplo, con "Limpiar") el formulario
        // se vuelve a montar y sus campos toman los valores de la URL.
        key={JSON.stringify(filters)}
        action="/ordenes"
        className={`grid gap-3 rounded-xl border border-line bg-card p-4 sm:items-end ${
          branches
            ? "sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
            : "sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
        }`}
      >
        <Input
          id="buscar"
          name="buscar"
          type="search"
          label="Buscar"
          placeholder="N.° de orden, DNI, RUC o nombre"
          defaultValue={filters.query ?? ""}
          maxLength={80}
        />
        <Select
          id="estado"
          name="estado"
          label="Estado"
          defaultValue={filters.status ?? ""}
        >
          <option value="">Todos</option>
          {ORDER_STATUS_LIST.map((status) => (
            <option key={status} value={status}>
              {orderStatusLabel(status)}
            </option>
          ))}
        </Select>
        <Select
          id="tipo"
          name="tipo"
          label="Tipo de atención"
          defaultValue={filters.type ?? ""}
        >
          <option value="">Todos</option>
          <option value="SERVICE">{ORDER_TYPE_LABELS.SERVICE}</option>
          <option value="WARRANTY">{ORDER_TYPE_LABELS.WARRANTY}</option>
        </Select>
        {branches ? (
          <Select
            id="sucursal"
            name="sucursal"
            label="Sucursal"
            defaultValue={filters.branchId ?? ""}
          >
            <option value="">Todas</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
                {branch.isActive ? "" : " (desactivada)"}
              </option>
            ))}
          </Select>
        ) : null}
        <div className="flex gap-2">
          <FormSubmitButton pendingLabel="Buscando…">Buscar</FormSubmitButton>
          {isFiltered ? (
            <Link href="/ordenes" className={buttonClassName("ghost")}>
              Limpiar
            </Link>
          ) : null}
        </div>
      </Form>

      <Suspense
        key={resultsKey}
        fallback={<TableLoading label="Cargando órdenes…" />}
      >
        <OrdersTable
          user={user}
          filters={filters}
          page={page}
          isFiltered={isFiltered}
        />
      </Suspense>
    </div>
  );
}

async function OrdersTable({
  user,
  filters,
  page,
  isFiltered,
}: {
  user: SessionUser;
  filters: OrderFilters;
  page: number;
  isFiltered: boolean;
}) {
  const result = await listOrders(user, filters, page);
  if (!result) return <NoAccess />;

  const orders = result.items;
  const isTechnician = user.role === "TECNICO";
  const listParams = listQueryParams(filters, result.pagination.page);
  // Al volver del detalle se conservan la búsqueda, los filtros y la página.
  const back = new URLSearchParams(
    Object.entries(listParams).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  ).toString();
  const detailHref = (id: string) =>
    back
      ? `/ordenes/${id}?volver=${encodeURIComponent(back)}`
      : `/ordenes/${id}`;

  if (orders.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-card p-6 text-center">
        <p className="font-medium text-fg">
          {isFiltered
            ? "No se encontraron órdenes"
            : isTechnician
              ? "Aún no tienes órdenes asignadas."
              : "Aún no hay órdenes registradas."}
        </p>
      </section>
    );
  }

  const pagination = (
    <Pagination
      pagination={result.pagination}
      basePath="/ordenes"
      params={listQueryParams(filters, 1)}
      itemsLabel="órdenes"
    />
  );

  // "Mis órdenes" del técnico (HU-12): número, equipo, falla, atención y estado,
  // con los reingresos (prioridad) primero.
  if (isTechnician) {
    return (
      <>
        <TechnicianOrders orders={orders} detailHref={detailHref} />
        {pagination}
      </>
    );
  }

  return (
    <>
      <div className="hidden md:block">
        <Table>
          <THead>
            <tr>
              <Th>N.° de orden</Th>
              <Th>Fecha</Th>
              <Th>Sucursal</Th>
              <Th>Cliente</Th>
              <Th>Equipo</Th>
              <Th>Atención</Th>
              <Th>Estado</Th>
              <Th>Técnico</Th>
            </tr>
          </THead>
          <TBody>
            {orders.map((order) => (
              <tr key={order.id} className="hover:bg-muted">
                <Td>
                  <Link
                    href={detailHref(order.id)}
                    className="rounded font-mono font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
                  >
                    {order.number}
                  </Link>
                </Td>
                <Td className="whitespace-nowrap text-fg-muted">
                  {formatLimaDate(order.receivedAt)}
                </Td>
                <Td>{order.branchName}</Td>
                <Td>{order.customerName}</Td>
                <Td>{order.equipmentTypeName}</Td>
                <Td>{ORDER_TYPE_LABELS[order.type]}</Td>
                <Td>
                  <OrderStatusBadge status={order.status} />
                </Td>
                <Td className={order.technicianName ? "" : "text-fg-muted"}>
                  {order.technicianName ?? "Sin asignar"}
                </Td>
              </tr>
            ))}
          </TBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {orders.map((order) => (
          <OrderCard key={order.id} order={order} href={detailHref(order.id)} />
        ))}
      </ul>
      {pagination}
    </>
  );
}

function TechnicianOrders({
  orders,
  detailHref,
}: {
  orders: OrderListItem[];
  detailHref: (id: string) => string;
}) {
  return (
    <>
      <div className="hidden md:block">
        <Table>
          <THead>
            <tr>
              <Th>N.° de orden</Th>
              <Th>Equipo</Th>
              <Th>Falla reportada</Th>
              <Th>Atención</Th>
              <Th>Estado</Th>
            </tr>
          </THead>
          <TBody>
            {orders.map((order) => (
              <tr key={order.id} className="hover:bg-muted">
                <Td>
                  <div className="flex flex-col items-start gap-1">
                    <Link
                      href={detailHref(order.id)}
                      className="rounded font-mono font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
                    >
                      {order.number}
                    </Link>
                    {order.isPriority ? <OrderPriorityTag /> : null}
                  </div>
                </Td>
                <Td>{order.equipmentTypeName}</Td>
                <Td className="max-w-xs">
                  <span className="line-clamp-2" title={order.reportedFault}>
                    {order.reportedFault}
                  </span>
                </Td>
                <Td>{ORDER_TYPE_LABELS[order.type]}</Td>
                <Td>
                  <OrderStatusBadge status={order.status} />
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
              href={detailHref(order.id)}
              className="flex flex-col gap-1 rounded-xl border border-line bg-card p-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <span className="font-mono font-medium text-accent-ink">
                    {order.number}
                  </span>
                  {order.isPriority ? <OrderPriorityTag /> : null}
                </span>
                <OrderStatusBadge status={order.status} />
              </span>
              <span className="text-sm font-medium text-fg">
                {order.equipmentTypeName} · {ORDER_TYPE_LABELS[order.type]}
              </span>
              <span className="line-clamp-2 text-sm text-fg-muted">
                {order.reportedFault}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function OrderCard({ order, href }: { order: OrderListItem; href: string }) {
  return (
    <li>
      <Link
        href={href}
        className="flex flex-col gap-1 rounded-xl border border-line bg-card p-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono font-medium text-accent-ink">
            {order.number}
          </span>
          <OrderStatusBadge status={order.status} />
        </div>
        <p className="font-medium text-fg">{order.customerName}</p>
        <p className="text-sm text-fg-muted">
          {order.equipmentTypeName} · {ORDER_TYPE_LABELS[order.type]}
        </p>
        <p className="text-sm text-fg-muted">
          {formatLimaDate(order.receivedAt)} · {order.branchName} ·{" "}
          {order.technicianName ?? "Sin asignar"}
        </p>
      </Link>
    </li>
  );
}

function OrdersSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex items-center justify-between">
        <div className="h-8 w-32 animate-pulse rounded bg-muted" />
        <div className="h-11 w-36 animate-pulse rounded-lg bg-muted" />
      </div>
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="h-80 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
