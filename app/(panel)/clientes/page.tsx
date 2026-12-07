import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";

import { SearchIcon, XIcon } from "@/components/icons/action-icons";
import { NoAccess } from "@/components/panel/no-access";
import { buttonClassName } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/ui/form-submit-button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { TableLoading } from "@/components/ui/table-loading";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { HOME_CRUMB } from "@/lib/breadcrumbs";
import { formatWhatsapp } from "@/lib/customer-search";
import { formatOrderCount } from "@/lib/order-labels";
import { parsePageParam } from "@/lib/pagination";
import { customerFiltersSchema } from "@/lib/schemas/customer";
import { requireUser, type SessionUser } from "@/services/auth";
import { canViewCustomers } from "@/services/authorization";
import { listCustomers } from "@/services/customers";

export const metadata: Metadata = { title: "Clientes" };

export default function CustomersPage({
  searchParams,
}: PageProps<"/clientes">) {
  return (
    <Suspense fallback={<CustomersSkeleton />}>
      <Customers searchParams={searchParams} />
    </Suspense>
  );
}

async function Customers({
  searchParams,
}: {
  searchParams: PageProps<"/clientes">["searchParams"];
}) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  // HU-21, criterio 4: los técnicos no ven la sección.
  if (!canViewCustomers(user.role)) return <NoAccess />;

  const filters = customerFiltersSchema.parse({ query: params.buscar });
  const page = parsePageParam(params.pagina);

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[HOME_CRUMB, { label: "Clientes" }]} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-fg">Clientes</h1>
        <p className="text-sm text-fg-muted">
          Clientes de todas las sucursales y la cantidad de órdenes de cada uno.
        </p>
      </div>

      <Form
        // key: con "Limpiar" el formulario se vuelve a montar y el campo toma
        // el valor de la URL.
        key={filters.query ?? ""}
        action="/clientes"
        className="grid gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <Input
          id="buscar"
          name="buscar"
          type="search"
          label="Buscar"
          placeholder="Nombre, DNI, RUC o WhatsApp"
          defaultValue={filters.query ?? ""}
          maxLength={80}
        />
        <div className="flex gap-2">
          <FormSubmitButton pendingLabel="Buscando…">
            <SearchIcon className="size-4" />
            Buscar
          </FormSubmitButton>
          {filters.query ? (
            <Link href="/clientes" className={buttonClassName("ghost")}>
              <XIcon className="size-4" />
              Limpiar
            </Link>
          ) : null}
        </div>
      </Form>

      {/* La key cambia con la búsqueda y la página: mientras llegan los nuevos
          resultados se muestra el spinner en lugar de la tabla anterior. */}
      <Suspense
        key={`${filters.query ?? ""}:${page}`}
        fallback={<TableLoading label="Cargando clientes…" />}
      >
        <CustomersTable user={user} query={filters.query} page={page} />
      </Suspense>
    </div>
  );
}

async function CustomersTable({
  user,
  query,
  page,
}: {
  user: SessionUser;
  query: string | undefined;
  page: number;
}) {
  const result = await listCustomers(user, { query }, page);
  if (!result) return <NoAccess />;
  const customers = result.items;

  if (customers.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-card p-6 text-center">
        {query ? (
          <>
            <p className="font-medium text-fg">No se encontraron clientes</p>
            <p className="mt-1 text-sm text-fg-muted">
              Revisa lo que escribiste o busca por otro dato.
            </p>
          </>
        ) : (
          <>
            <p className="font-medium text-fg">Aún no hay clientes</p>
            <p className="mt-1 text-sm text-fg-muted">
              Los clientes se registran al crear su primera orden.
            </p>
          </>
        )}
      </section>
    );
  }

  return (
    <>
      <div className="hidden md:block">
        <Table>
          <THead>
            <tr>
              <Th>Cliente</Th>
              <Th>Documento</Th>
              <Th>WhatsApp</Th>
              <Th className="text-right">Órdenes</Th>
            </tr>
          </THead>
          <TBody>
            {customers.map((customer) => (
              <tr key={customer.id} className="hover:bg-muted">
                <Td>
                  <Link
                    href={`/clientes/${customer.id}`}
                    className="rounded font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
                  >
                    {customer.name}
                  </Link>
                </Td>
                <Td>
                  <span className="text-fg-muted">{customer.documentType}</span>{" "}
                  <span className="font-mono">{customer.documentNumber}</span>
                </Td>
                <Td className="font-mono">
                  {formatWhatsapp(customer.whatsapp)}
                </Td>
                <Td className="text-right font-mono">{customer.orderCount}</Td>
              </tr>
            ))}
          </TBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {customers.map((customer) => (
          <li key={customer.id}>
            <Link
              href={`/clientes/${customer.id}`}
              className="flex flex-col gap-1 rounded-xl border border-line bg-card p-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
            >
              <span className="font-medium break-words text-accent-ink">
                {customer.name}
              </span>
              <span className="text-sm text-fg-muted">
                {customer.documentType}{" "}
                <span className="font-mono">{customer.documentNumber}</span>
                {" · WhatsApp "}
                <span className="font-mono">
                  {formatWhatsapp(customer.whatsapp)}
                </span>
              </span>
              <span className="text-sm text-fg-muted">
                {formatOrderCount(customer.orderCount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination
        pagination={result.pagination}
        basePath="/clientes"
        params={{ buscar: query }}
        itemsLabel="clientes"
      />
    </>
  );
}

function CustomersSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-14 w-72 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
