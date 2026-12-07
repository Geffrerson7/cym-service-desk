import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";

import { SearchIcon, XIcon } from "@/components/icons/action-icons";
import { ConfirmActionButton } from "@/components/panel/confirm-action-button";
import { NoAccess } from "@/components/panel/no-access";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { StatusPill } from "@/components/panel/status-pill";
import { buttonClassName } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/ui/form-submit-button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { HOME_CRUMB, SETTINGS_CRUMB } from "@/lib/breadcrumbs";
import { parsePageParam } from "@/lib/pagination";
import { formatSchedule } from "@/lib/schedule";
import { branchFiltersSchema } from "@/lib/schemas/branch";
import { requireUser } from "@/services/auth";
import { type BranchListItem, listBranches } from "@/services/branches";

import { setBranchActiveAction } from "./actions";
import { CreateBranchButton, EditBranchButton } from "./branch-dialogs";

export const metadata: Metadata = { title: "Sucursales" };

export default function BranchesPage({
  searchParams,
}: PageProps<"/configuracion/sucursales">) {
  return (
    <Suspense fallback={<BranchesSkeleton />}>
      <Branches searchParams={searchParams} />
    </Suspense>
  );
}

async function Branches({
  searchParams,
}: {
  searchParams: PageProps<"/configuracion/sucursales">["searchParams"];
}) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  const filters = branchFiltersSchema.parse({ query: params.buscar });
  const result = await listBranches(
    user,
    parsePageParam(params.pagina),
    filters.query,
  );
  if (!result) return <NoAccess />;
  const branches = result.items;
  const readOnly = user.role === "DEMO";

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[HOME_CRUMB, SETTINGS_CRUMB, { label: "Sucursales" }]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-fg">Sucursales</h1>
        <CreateBranchButton
          disabled={readOnly}
          defaultOpen={params.nueva === "1"}
        />
      </div>

      <Form
        // key: con "Limpiar" el formulario se vuelve a montar y el campo toma
        // el valor de la URL.
        key={filters.query ?? ""}
        action="/configuracion/sucursales"
        className="grid gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <Input
          id="buscar"
          name="buscar"
          type="search"
          label="Buscar"
          placeholder="Nombre de la sucursal"
          defaultValue={filters.query ?? ""}
          maxLength={80}
        />
        <div className="flex gap-2">
          <FormSubmitButton pendingLabel="Buscando…">
            <SearchIcon className="size-4" />
            Buscar
          </FormSubmitButton>
          {filters.query ? (
            <Link
              href="/configuracion/sucursales"
              className={buttonClassName("ghost")}
            >
              <XIcon className="size-4" />
              Limpiar
            </Link>
          ) : null}
        </div>
      </Form>

      {branches.length === 0 ? (
        <section className="rounded-2xl border border-line bg-card p-6 text-center">
          {filters.query ? (
            <>
              <p className="font-medium text-fg">
                Ninguna sucursal coincide con “{filters.query}”.
              </p>
              <p className="mt-1 text-sm text-fg-muted">
                Revisa el nombre o pulsa “Limpiar” para ver todas.
              </p>
            </>
          ) : (
            <>
              <p className="font-medium text-fg">Aún no hay sucursales.</p>
              <p className="mt-1 text-sm text-fg-muted">
                Registra la primera con el botón “Nueva sucursal”.
              </p>
            </>
          )}
        </section>
      ) : (
        <>
          {/* Escritorio y tablet */}
          <div className="hidden md:block">
            <Table>
              <THead>
                <tr>
                  <Th>Nombre</Th>
                  <Th>Prefijo</Th>
                  <Th>Dirección y horario</Th>
                  <Th>Estado</Th>
                  <Th className="text-right">Personal</Th>
                  <Th>
                    <span className="sr-only">Acciones</span>
                  </Th>
                </tr>
              </THead>
              <TBody>
                {branches.map((branch) => (
                  <tr key={branch.id} className="hover:bg-muted">
                    <Td className="font-medium">{branch.name}</Td>
                    <Td className="font-mono">{branch.prefix}</Td>
                    <Td>
                      <span className="block text-fg-muted">
                        {branch.address}
                      </span>
                      <span className="block text-xs text-fg-muted">
                        {formatSchedule(branch.openingSchedule)}
                      </span>
                    </Td>
                    <Td>
                      <StatusPill active={branch.isActive} />
                    </Td>
                    <Td className="text-right font-mono">
                      {branch.staffCount}
                    </Td>
                    <Td>
                      <BranchActions
                        branch={branch}
                        readOnly={readOnly}
                        iconOnly
                      />
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          </div>

          {/* Celular */}
          <ul className="flex flex-col gap-3 md:hidden">
            {branches.map((branch) => (
              <li
                key={branch.id}
                className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-fg">{branch.name}</span>
                  <span className="font-mono text-sm text-fg-muted">
                    {branch.prefix}
                  </span>
                </div>
                <p className="text-sm text-fg-muted">{branch.address}</p>
                <p className="text-xs text-fg-muted">
                  {formatSchedule(branch.openingSchedule)}
                </p>
                <div className="flex items-center justify-between gap-2 text-sm text-fg-muted">
                  <StatusPill active={branch.isActive} />
                  <span>
                    {branch.staffCount}{" "}
                    {branch.staffCount === 1 ? "persona" : "personas"}
                  </span>
                </div>
                <BranchActions branch={branch} readOnly={readOnly} />
              </li>
            ))}
          </ul>
          <Pagination
            pagination={result.pagination}
            basePath="/configuracion/sucursales"
            params={{ buscar: filters.query }}
            itemsLabel="sucursales"
          />
        </>
      )}
    </div>
  );
}

function BranchActions({
  branch,
  readOnly,
  iconOnly = false,
}: {
  branch: BranchListItem;
  readOnly: boolean;
  /** En la tabla: íconos con tooltip. En el celular: botones con texto. */
  iconOnly?: boolean;
}) {
  return (
    <div
      className={iconOnly ? "flex justify-end gap-1" : "flex flex-wrap gap-2"}
    >
      <EditBranchButton
        iconOnly={iconOnly}
        disabled={readOnly}
        branch={{
          id: branch.id,
          name: branch.name,
          prefix: branch.prefix,
          address: branch.address,
          whatsapp: branch.whatsapp,
          openingSchedule: branch.openingSchedule,
          canEditPrefix: branch.canEditPrefix,
        }}
      />
      {branch.isActive ? (
        <ConfirmActionButton
          action={setBranchActiveAction.bind(null, branch.id, false)}
          disabled={readOnly}
          icon={iconOnly ? "deactivate" : undefined}
          triggerLabel="Desactivar"
          triggerSrLabel={branch.name}
          triggerVariant="ghost"
          title={`¿Desactivar ${branch.name}?`}
          description="Ya no aparecerá para registrar órdenes ni para recibir transferencias. Sus órdenes anteriores se seguirán viendo."
          confirmLabel="Desactivar sucursal"
          successMessage={`${branch.name} se desactivó.`}
          confirmVariant="danger"
        />
      ) : (
        <ConfirmActionButton
          action={setBranchActiveAction.bind(null, branch.id, true)}
          disabled={readOnly}
          icon={iconOnly ? "reactivate" : undefined}
          triggerLabel="Reactivar"
          triggerSrLabel={branch.name}
          triggerVariant="ghost"
          title={`¿Reactivar ${branch.name}?`}
          description="Volverá a aparecer para registrar órdenes y recibir transferencias."
          confirmLabel="Reactivar sucursal"
          successMessage={`${branch.name} se reactivó.`}
        />
      )}
    </div>
  );
}

function BranchesSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex items-center justify-between">
        <div className="h-8 w-40 animate-pulse rounded bg-muted" />
        <div className="h-11 w-36 animate-pulse rounded-lg bg-muted" />
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
