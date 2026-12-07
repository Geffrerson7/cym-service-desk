import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";

import {
  BoardIcon,
  ListIcon,
  SearchIcon,
  XIcon,
} from "@/components/icons/action-icons";
import { OrderPriorityTag } from "@/components/order-priority-tag";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { NoAccess } from "@/components/panel/no-access";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClassName } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/ui/form-submit-button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { TableLoading } from "@/components/ui/table-loading";
import { HOME_CRUMB, ordersCrumb } from "@/lib/breadcrumbs";
import { formatLimaDate } from "@/lib/dates";
import {
  ORDER_TYPE_LABELS,
  QUOTE_FILTER_LABELS,
  STA_SHIPMENT_LABELS,
} from "@/lib/order-labels";
import { ORDER_STATUS_LIST, orderStatusLabel } from "@/lib/order-status";
import { parsePageParam } from "@/lib/pagination";
import {
  type OrderFilters,
  orderFiltersSchema,
  QUOTE_FILTERS,
} from "@/lib/schemas/order";
import { requireUser, type SessionUser } from "@/services/auth";
import { listBranchOptions } from "@/services/branches";
import { Alert } from "@/components/ui/alert";
import { DEMO_READ_ONLY } from "@/services/authorization";
import {
  countOrderDrafts,
  DRAFT_NOT_FOUND,
  getOrderDraftForForm,
} from "@/services/order-drafts";
import {
  getOrderFormOptions,
  getTechnicianBoard,
  listOrders,
  type OrderListItem,
  searchReentryCandidates,
} from "@/services/orders";

import { DraftsSection } from "./drafts-section";
import {
  listQueryParams,
  type OrdersTab,
  type OrdersView,
  parseOrdersTab,
  parseViewParam,
} from "./list-query";
import { NewOrderButton } from "./new-order-button";
import type { NewOrderDraft } from "./order-form";
import { ReentryButton, type ReentryDraft } from "./reentry-button";
import { TechnicianBoard } from "./technician-board";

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
  // Filtros en la URL (?buscar=…&estado=…&tipo=…&sucursal=…&envio=…&cotizacion=…); valores inválidos se ignoran.
  const filters = orderFiltersSchema.parse({
    query: params.buscar,
    status: params.estado,
    type: params.tipo,
    branchId: params.sucursal,
    shipment: params.envio,
    quote: params.cotizacion,
  });
  const page = parsePageParam(params.pagina);
  const [formOptions, branches] = await Promise.all([
    getOrderFormOptions(user),
    listBranchOptions(user),
  ]);

  const isTechnician = user.role === "TECNICO";
  // Pestañas "Órdenes" y "Borradores": solo quien registra órdenes (y DEMO).
  const tab: OrdersTab = formOptions
    ? parseOrdersTab(params.pestana)
    : "ordenes";
  const [draftCount, openDraft] = await Promise.all([
    formOptions ? countOrderDrafts(user) : null,
    tab === "borradores" && typeof params.borrador === "string"
      ? loadDraftToContinue(user, params.borrador)
      : null,
  ]);
  // HU-14: "Mis órdenes" del técnico abre en el tablero; los administradores
  // mantienen su listado.
  const view: OrdersView = isTechnician
    ? parseViewParam(params.vista)
    : "lista";
  const isFiltered = Boolean(
    filters.query ||
    filters.status ||
    filters.type ||
    filters.branchId ||
    filters.shipment ||
    filters.quote,
  );
  // Cambia con cada búsqueda, filtro o página: muestra el spinner de la tabla.
  const resultsKey = JSON.stringify({ ...filters, page });
  const clearHref = isTechnician ? "/ordenes?vista=lista" : "/ordenes";

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[HOME_CRUMB, { label: ordersCrumb(user.role).label }]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-fg">
          {isTechnician ? "Mis órdenes" : "Órdenes"}
        </h1>
        {isTechnician ? <ViewSwitch view={view} /> : null}
        {formOptions ? (
          <div className="flex flex-wrap gap-3">
            <ReentryButton
              key={openDraft?.reentry?.id ?? "reingreso"}
              options={formOptions}
              draft={openDraft?.reentry ?? undefined}
              disabled={
                user.role === "DEMO" || formOptions.branches?.length === 0
              }
            />
            <NewOrderButton
              key={openDraft?.newOrder?.id ?? "nueva"}
              options={formOptions}
              draft={openDraft?.newOrder ?? undefined}
              disabled={
                user.role === "DEMO" ||
                formOptions.equipmentTypes.length === 0 ||
                formOptions.branches?.length === 0
              }
            />
          </div>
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

      {formOptions ? <OrdersTabs active={tab} draftCount={draftCount} /> : null}

      {openDraft?.notice ? (
        <Alert variant="error">{openDraft.notice}</Alert>
      ) : null}

      {tab === "borradores" ? (
        <Suspense
          key={`borradores:${page}`}
          fallback={<TableLoading label="Cargando borradores…" />}
        >
          <DraftsSection user={user} page={page} />
        </Suspense>
      ) : view === "tablero" ? (
        <Suspense fallback={<BoardSkeleton />}>
          <BoardSection user={user} />
        </Suspense>
      ) : (
        <>
          {/* <Form> de next/form: busca sin recargar la página y permite mostrar
          el spinner en el botón mientras llegan los resultados. */}
          <Form
            // key: al cambiar los filtros (por ejemplo, con "Limpiar") el formulario
            // se vuelve a montar y sus campos toman los valores de la URL.
            key={JSON.stringify(filters)}
            action="/ordenes"
            // Dos filas en escritorio: búsqueda, estado y tipo; luego envío,
            // cotización, sucursal (si aplica) y los botones, a la derecha.
            className="grid gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-2 sm:items-end lg:grid-cols-4"
          >
            {isTechnician ? (
              <input type="hidden" name="vista" value="lista" />
            ) : null}
            <div className="sm:col-span-2">
              <Input
                id="buscar"
                name="buscar"
                type="search"
                label="Buscar"
                placeholder="N.° de orden, DNI, RUC o nombre"
                defaultValue={filters.query ?? ""}
                maxLength={80}
              />
            </div>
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
            {/* HU-18: órdenes en "Enviado a la marca" por enviar o ya en la marca. */}
            <Select
              id="envio"
              name="envio"
              label="Envío a la marca"
              defaultValue={filters.shipment ?? ""}
            >
              <option value="">Todos</option>
              <option value="por-enviar">{STA_SHIPMENT_LABELS.PENDING}</option>
              <option value="en-la-marca">{STA_SHIPMENT_LABELS.SENT}</option>
            </Select>
            {/* La cotización de la tienda o de la marca, según su respuesta. */}
            <Select
              id="cotizacion"
              name="cotizacion"
              label="Cotización"
              defaultValue={filters.quote ?? ""}
            >
              <option value="">Todas</option>
              {QUOTE_FILTERS.map((value) => (
                <option key={value} value={value}>
                  {QUOTE_FILTER_LABELS[value]}
                </option>
              ))}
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
            <div className="flex gap-2 sm:col-span-2 sm:justify-end lg:col-span-1 lg:col-start-4">
              <FormSubmitButton pendingLabel="Buscando…">
                <SearchIcon className="size-4" />
                Buscar
              </FormSubmitButton>
              {isFiltered ? (
                <Link href={clearHref} className={buttonClassName("ghost")}>
                  <XIcon className="size-4" />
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
              view={view}
              isFiltered={isFiltered}
            />
          </Suspense>
        </>
      )}
    </div>
  );
}

/** Selector "Tablero / Lista" de "Mis órdenes" del técnico (HU-14). */
function ViewSwitch({ view }: { view: OrdersView }) {
  const options = [
    { value: "tablero", label: "Tablero", href: "/ordenes", Icon: BoardIcon },
    {
      value: "lista",
      label: "Lista",
      href: "/ordenes?vista=lista",
      Icon: ListIcon,
    },
  ] as const;
  return (
    <nav aria-label="Vista de mis órdenes">
      <ul className="flex rounded-lg border border-line bg-card p-1">
        {options.map(({ value, label, href, Icon }) => {
          const current = view === value;
          return (
            <li key={value}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none ${
                  current
                    ? "bg-accent text-accent-fg"
                    : "text-fg-muted hover:bg-muted hover:text-fg"
                }`}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Tablero del técnico: todas sus órdenes activas por estado (HU-14). */
async function BoardSection({ user }: { user: SessionUser }) {
  const board = await getTechnicianBoard(user);
  if (!board) return <NoAccess />;
  if (board.cards.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-card p-6 text-center">
        <p className="font-medium text-fg">
          No tienes órdenes activas asignadas.
        </p>
        <p className="text-sm text-fg-muted">
          Las entregadas y cerradas están en la{" "}
          <Link
            href="/ordenes?vista=lista"
            className="rounded text-accent-ink underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            lista
          </Link>
          .
        </p>
      </section>
    );
  }
  return <TechnicianBoard board={board} />;
}

function BoardSkeleton() {
  return (
    <div
      className="flex gap-4 overflow-hidden"
      role="status"
      aria-label="Cargando el tablero…"
    >
      {[0, 1, 2, 3].map((column) => (
        <div
          key={column}
          className="h-96 w-72 shrink-0 animate-pulse rounded-xl bg-muted"
        />
      ))}
    </div>
  );
}

async function OrdersTable({
  user,
  filters,
  page,
  view,
  isFiltered,
}: {
  user: SessionUser;
  filters: OrderFilters;
  page: number;
  view: OrdersView;
  isFiltered: boolean;
}) {
  const result = await listOrders(user, filters, page);
  if (!result) return <NoAccess />;

  const orders = result.items;
  const isTechnician = user.role === "TECNICO";
  const listParams = listQueryParams(filters, result.pagination.page, view);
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
      params={listQueryParams(filters, 1, view)}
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
                  <OrderStatusCell order={order} />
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
                  <OrderStatusCell order={order} />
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
                <OrderStatusCell order={order} />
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
          <OrderStatusCell order={order} />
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

/** Estado de la orden y, en "Enviado a la marca", si está por enviar o ya en la marca (HU-18). */
function OrderStatusCell({ order }: { order: OrderListItem }) {
  if (!order.staShipment) return <OrderStatusBadge status={order.status} />;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <OrderStatusBadge status={order.status} />
      <span className="text-xs text-fg-muted">
        {STA_SHIPMENT_LABELS[order.staShipment]}
      </span>
    </span>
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

/**
 * Borrador que se continúa (?borrador=…): sus datos para abrir el formulario
 * o, si ya no se puede, el aviso que se muestra en la pestaña.
 */
async function loadDraftToContinue(
  user: SessionUser,
  draftId: string,
): Promise<{
  newOrder?: NewOrderDraft;
  reentry?: ReentryDraft;
  notice?: string;
}> {
  // La cuenta demo ve los borradores, pero no los continúa.
  if (user.role === "DEMO") return { notice: DEMO_READ_ONLY };
  const draft = await getOrderDraftForForm(user, draftId);
  if (!draft) return { notice: DRAFT_NOT_FOUND };
  if (draft.kind === "NEW_ORDER") {
    return { newOrder: { id: draft.id, values: draft.values } };
  }
  // El reingreso necesita la orden original tal como está ahora (su plazo
  // de garantía de servicio pudo cambiar desde que se guardó el borrador).
  const candidates = await searchReentryCandidates(user, {
    kind: "number",
    number: draft.originalNumber,
  });
  const original = candidates.ok
    ? candidates.data.find(
        (candidate) => candidate.id === draft.originalOrderId,
      )
    : undefined;
  if (!original?.source) {
    return {
      notice: `No se puede continuar este borrador: la orden ${draft.originalNumber} ya no admite reingreso. Puedes eliminarlo.`,
    };
  }
  return {
    reentry: {
      id: draft.id,
      values: draft.values,
      original: { ...original, source: original.source },
    },
  };
}

/** Pestañas "Órdenes" y "Borradores (N)". */
function OrdersTabs({
  active,
  draftCount,
}: {
  active: OrdersTab;
  draftCount: number | null;
}) {
  const tabs: { id: OrdersTab; label: string; href: string }[] = [
    { id: "ordenes", label: "Órdenes", href: "/ordenes" },
    {
      id: "borradores",
      label: draftCount ? `Borradores (${draftCount})` : "Borradores",
      href: "/ordenes?pestana=borradores",
    },
  ];
  return (
    <nav aria-label="Secciones de órdenes" className="overflow-x-auto">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                aria-current={selected ? "page" : undefined}
                className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none ${
                  selected
                    ? "border-accent-ink text-fg"
                    : "border-transparent text-fg-muted hover:text-fg"
                }`}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
