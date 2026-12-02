import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { OrderPriorityTag } from "@/components/order-priority-tag";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { NoAccess } from "@/components/panel/no-access";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { formatLimaDate } from "@/lib/dates";
import { formatActiveOrders } from "@/lib/order-labels";
import { requireUser } from "@/services/auth";
import { getTechnicianWorkload } from "@/services/technicians";

export const metadata: Metadata = { title: "Órdenes del técnico" };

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
  const backHref =
    typeof query.sucursal === "string" && query.sucursal
      ? `/tecnicos?sucursal=${encodeURIComponent(query.sucursal)}`
      : "/tecnicos";

  const result = await getTechnicianWorkload(user, id);
  if (result.status === "not_found") notFound();
  if (result.status === "forbidden") {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href={backHref} />
        <NoAccess message="No tienes acceso a este técnico." />
      </div>
    );
  }
  const { technician } = result;

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={backHref} />

      <header className="flex flex-col gap-1 rounded-2xl border border-line bg-card p-5">
        <h1 className="text-2xl font-semibold text-fg">{technician.name}</h1>
        <p className="text-sm text-fg-muted">
          Técnico{technician.branchName ? ` · ${technician.branchName}` : ""}
          {technician.isActive ? "" : " · Cuenta desactivada"}
        </p>
        <p className="font-medium text-fg">
          {formatActiveOrders(technician.orders.length)}
        </p>
      </header>

      {technician.orders.length === 0 ? (
        <section className="rounded-2xl border border-line bg-card p-6 text-center">
          <p className="font-medium text-fg">
            No tiene órdenes activas en este momento.
          </p>
        </section>
      ) : (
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
                {technician.orders.map((order) => (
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
            {technician.orders.map((order) => (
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
        </>
      )}
    </div>
  );
}

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 w-fit items-center gap-1 rounded-lg text-sm font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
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
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
