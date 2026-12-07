import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { NewOrderButton } from "@/app/(panel)/ordenes/new-order-button";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { NoAccess } from "@/components/panel/no-access";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { TableLoading } from "@/components/ui/table-loading";
import { HOME_CRUMB } from "@/lib/breadcrumbs";
import { formatWhatsapp } from "@/lib/customer-search";
import { formatLimaDate } from "@/lib/dates";
import { formatOrderCount } from "@/lib/order-labels";
import { parsePageParam } from "@/lib/pagination";
import { requireUser, type SessionUser } from "@/services/auth";
import {
  type CustomerOrderItem,
  getCustomerDetail,
  listCustomerOrders,
} from "@/services/customers";
import { getOrderFormOptions } from "@/services/orders";

import { EditCustomerButton } from "./edit-customer-button";

export const metadata: Metadata = { title: "Detalle del cliente" };

const ORDER_LINK =
  "inline-flex min-h-11 items-center rounded font-mono font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none";

export default function CustomerPage({
  params,
  searchParams,
}: PageProps<"/clientes/[id]">) {
  return (
    <Suspense fallback={<CustomerSkeleton />}>
      <Customer params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Customer({
  params,
  searchParams,
}: {
  params: PageProps<"/clientes/[id]">["params"];
  searchParams: PageProps<"/clientes/[id]">["searchParams"];
}) {
  const [{ id }, query, user] = await Promise.all([
    params,
    searchParams,
    requireUser(),
  ]);
  const page = parsePageParam(query.pagina);

  const result = await getCustomerDetail(user, id);
  if (result.status === "not_found") notFound();
  if (result.status === "forbidden") return <NoAccess />;
  const { customer } = result;
  const formOptions = await getOrderFormOptions(user);
  const documentLabel = customer.documentType === "RUC" ? "RUC" : "DNI";

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          HOME_CRUMB,
          { label: "Clientes", href: "/clientes" },
          { label: customer.name },
        ]}
      />
      <Link
        href="/clientes"
        className="hidden min-h-11 w-fit items-center gap-1 rounded-lg text-sm font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none md:inline-flex"
      >
        <span aria-hidden="true">←</span> Volver a clientes
      </Link>

      <header className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-2xl font-semibold break-words text-fg">
              {customer.name}
            </h1>
            <p className="text-sm text-fg-muted">
              {customer.documentType === "RUC" ? "Empresa" : "Persona"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {/* HU-23: solo WhatsApp y correo; DEMO lo ve deshabilitado. */}
            <EditCustomerButton
              customer={customer}
              disabled={user.role === "DEMO"}
            />
            {/* HU-22, criterio 4: el formulario se abre con los datos del cliente. */}
            {formOptions ? (
              <NewOrderButton
                options={formOptions}
                customer={{
                  documentType: customer.documentType,
                  documentNumber: customer.documentNumber,
                  name: customer.name,
                  whatsapp: customer.whatsapp,
                  email: customer.email,
                }}
                disabled={
                  user.role === "DEMO" ||
                  formOptions.equipmentTypes.length === 0 ||
                  formOptions.branches?.length === 0
                }
              />
            ) : null}
          </div>
        </div>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Field label={documentLabel}>
            <span className="font-mono">{customer.documentNumber}</span>
          </Field>
          <Field label="WhatsApp">
            <span className="font-mono">
              {formatWhatsapp(customer.whatsapp)}
            </span>
          </Field>
          <Field label="Correo">
            {customer.email ? (
              <span className="break-all">{customer.email}</span>
            ) : (
              <span className="text-fg-muted">Sin correo</span>
            )}
          </Field>
        </dl>
      </header>

      <section aria-labelledby="orders-title" className="flex flex-col gap-4">
        <h2 id="orders-title" className="text-lg font-semibold text-fg">
          Órdenes en todas las sucursales
        </h2>
        <Suspense
          key={page}
          fallback={<TableLoading label="Cargando órdenes…" />}
        >
          <CustomerOrders user={user} customerId={customer.id} page={page} />
        </Suspense>
      </section>
    </div>
  );
}

async function CustomerOrders({
  user,
  customerId,
  page,
}: {
  user: SessionUser;
  customerId: string;
  page: number;
}) {
  const result = await listCustomerOrders(user, customerId, page);
  if (!result) return <NoAccess />;
  const orders = result.items;

  if (orders.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-card p-6 text-center">
        <p className="font-medium text-fg">Este cliente aún no tiene órdenes</p>
      </section>
    );
  }

  const hasSummaries = orders.some((order) => order.href === null);

  return (
    <>
      <p className="text-sm text-fg-muted">
        {formatOrderCount(result.pagination.total)}, de la más reciente a la más
        antigua.
        {hasSummaries
          ? " Las órdenes de otras sucursales se muestran solo en resumen."
          : ""}
      </p>
      <div className="hidden md:block">
        <Table>
          <THead>
            <tr>
              <Th>N.° de orden</Th>
              <Th>Sucursal</Th>
              <Th>Equipo</Th>
              <Th>Estado</Th>
              <Th>Ingreso</Th>
            </tr>
          </THead>
          <TBody>
            {orders.map((order) => (
              <tr key={order.number} className="hover:bg-muted">
                <Td>
                  <OrderNumber order={order} />
                </Td>
                <Td>{order.branchName}</Td>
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
          <li
            key={order.number}
            className="flex flex-col gap-1 rounded-xl border border-line bg-card p-4"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <OrderNumber order={order} />
              <OrderStatusBadge status={order.status} />
            </span>
            <span className="text-sm text-fg">{order.equipment}</span>
            <span className="text-sm text-fg-muted">
              {order.branchName} · Ingresó el {formatLimaDate(order.receivedAt)}
            </span>
          </li>
        ))}
      </ul>

      <Pagination
        pagination={result.pagination}
        basePath={`/clientes/${customerId}`}
        itemsLabel="órdenes"
      />
    </>
  );
}

/** Número con enlace al detalle; sin enlace si la orden es de otra sucursal. */
function OrderNumber({ order }: { order: CustomerOrderItem }) {
  if (order.href) {
    return (
      <Link href={order.href} className={ORDER_LINK}>
        {order.number}
      </Link>
    );
  }
  return (
    <span className="flex flex-col">
      <span className="font-mono font-medium text-fg">{order.number}</span>
      <span className="text-xs text-fg-muted">Solo resumen</span>
    </span>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="text-fg">{children}</dd>
    </div>
  );
}

function CustomerSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-11 w-40 animate-pulse rounded bg-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
