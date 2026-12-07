import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";

import { FilterIcon, XIcon } from "@/components/icons/action-icons";
import { NoAccess } from "@/components/panel/no-access";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClassName } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/ui/form-submit-button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { TableLoading } from "@/components/ui/table-loading";
import { HOME_CRUMB } from "@/lib/breadcrumbs";
import { formatActiveOrders } from "@/lib/order-labels";
import { parsePageParam } from "@/lib/pagination";
import { requireUser, type SessionUser } from "@/services/auth";
import { technicianScopeFor } from "@/services/authorization";
import { listBranchOptions } from "@/services/branches";
import { listTechnicianWorkload } from "@/services/technicians";

export const metadata: Metadata = { title: "Técnicos" };

const filtersSchema = z.object({
  branchId: z.string().min(1).optional().catch(undefined),
});

export default function TechniciansPage({
  searchParams,
}: PageProps<"/tecnicos">) {
  return (
    <Suspense fallback={<TechniciansSkeleton />}>
      <Technicians searchParams={searchParams} />
    </Suspense>
  );
}

async function Technicians({
  searchParams,
}: {
  searchParams: PageProps<"/tecnicos">["searchParams"];
}) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  if (!technicianScopeFor(user)) return <NoAccess />;

  const filters = filtersSchema.parse({ branchId: params.sucursal });
  const page = parsePageParam(params.pagina);
  // Solo el administrador general (y demo) elige la sucursal (HU-11, criterio 4).
  const branches = await listBranchOptions(user);
  const showBranch = branches !== null;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[HOME_CRUMB, { label: "Técnicos" }]} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-fg">Técnicos</h1>
        <p className="text-sm text-fg-muted">
          {showBranch || !user.branchName
            ? "Técnicos activos y sus órdenes activas, para repartir el trabajo."
            : `Técnicos activos de ${user.branchName} y sus órdenes activas, para repartir el trabajo.`}
        </p>
      </div>

      {branches ? (
        // <Form> de next/form: filtra sin recargar la página y permite mostrar
        // el spinner en el botón mientras llegan los resultados.
        <Form
          // key: al cambiar el filtro (por ejemplo, con "Limpiar") el formulario
          // se vuelve a montar y el campo toma el valor de la URL.
          key={filters.branchId ?? "todas"}
          action="/tecnicos"
          className="grid gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-end"
        >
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
          <div className="flex gap-2">
            <FormSubmitButton pendingLabel="Filtrando…">
              <FilterIcon className="size-4" />
              Filtrar
            </FormSubmitButton>
            {filters.branchId ? (
              <Link href="/tecnicos" className={buttonClassName("ghost")}>
                <XIcon className="size-4" />
                Limpiar
              </Link>
            ) : null}
          </div>
        </Form>
      ) : null}

      {/* La key cambia con el filtro y la página: mientras llegan los nuevos
          resultados se muestra el spinner en lugar de la tabla anterior. */}
      <Suspense
        key={`${filters.branchId ?? "todas"}:${page}`}
        fallback={<TableLoading label="Cargando técnicos…" />}
      >
        <TechniciansTable
          user={user}
          branchId={filters.branchId}
          page={page}
          showBranch={showBranch}
        />
      </Suspense>
    </div>
  );
}

async function TechniciansTable({
  user,
  branchId,
  page,
  showBranch,
}: {
  user: SessionUser;
  branchId: string | undefined;
  page: number;
  showBranch: boolean;
}) {
  const result = await listTechnicianWorkload(user, { branchId }, page);
  if (!result) return <NoAccess />;
  const technicians = result.items;
  const detailHref = (id: string) =>
    branchId
      ? `/tecnicos/${id}?sucursal=${encodeURIComponent(branchId)}`
      : `/tecnicos/${id}`;

  if (technicians.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-card p-6 text-center">
        <p className="font-medium text-fg">
          {showBranch
            ? "No hay técnicos activos con ese filtro."
            : "Tu sucursal aún no tiene técnicos activos."}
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
              <Th>Técnico</Th>
              {showBranch ? <Th>Sucursal</Th> : null}
              <Th className="text-right">Órdenes activas</Th>
            </tr>
          </THead>
          <TBody>
            {technicians.map((technician) => (
              <tr key={technician.id} className="hover:bg-muted">
                <Td>
                  <Link
                    href={detailHref(technician.id)}
                    className="rounded font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
                  >
                    {technician.name}
                  </Link>
                </Td>
                {showBranch ? (
                  <Td>{technician.branchName ?? "Sin sucursal"}</Td>
                ) : null}
                <Td className="text-right font-mono">
                  {technician.activeOrders}
                </Td>
              </tr>
            ))}
          </TBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {technicians.map((technician) => (
          <li key={technician.id}>
            <Link
              href={detailHref(technician.id)}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card p-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium text-fg">
                  {technician.name}
                </span>
                {showBranch ? (
                  <span className="text-sm text-fg-muted">
                    {technician.branchName ?? "Sin sucursal"}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 text-sm text-fg-muted">
                {formatActiveOrders(technician.activeOrders)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination
        pagination={result.pagination}
        basePath="/tecnicos"
        params={{ sucursal: branchId }}
        itemsLabel="técnicos"
      />
    </>
  );
}

function TechniciansSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-14 w-72 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
