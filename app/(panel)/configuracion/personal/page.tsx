import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";

import { FilterIcon, PlusIcon, XIcon } from "@/components/icons/action-icons";
import { ConfirmActionButton } from "@/components/panel/confirm-action-button";
import { NoAccess } from "@/components/panel/no-access";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { StatusPill } from "@/components/panel/status-pill";
import { buttonClassName } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/ui/form-submit-button";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { TableLoading } from "@/components/ui/table-loading";
import { HOME_CRUMB, SETTINGS_CRUMB } from "@/lib/breadcrumbs";
import { parsePageParam } from "@/lib/pagination";
import { ROLE_LABELS } from "@/lib/roles";
import { type StaffFilters, staffFiltersSchema } from "@/lib/schemas/staff";
import { requireUser, type SessionUser } from "@/services/auth";
import { listBranchOptions } from "@/services/branches";
import { listStaff, type StaffListItem } from "@/services/staff";

import { setStaffActiveAction } from "./actions";
import {
  ChangeStaffBranchButton,
  CreateStaffButton,
  EditStaffButton,
  ResetPasswordButton,
} from "./staff-dialogs";
import type { BranchChoice } from "./staff-form";

export const metadata: Metadata = { title: "Personal" };

export default function StaffPage({
  searchParams,
}: PageProps<"/configuracion/personal">) {
  return (
    <Suspense fallback={<StaffSkeleton />}>
      <Staff searchParams={searchParams} />
    </Suspense>
  );
}

async function Staff({
  searchParams,
}: {
  searchParams: PageProps<"/configuracion/personal">["searchParams"];
}) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  // Filtros en la URL (?sucursal=…&rol=…); valores inválidos se ignoran.
  const filters = staffFiltersSchema.parse({
    branchId: params.sucursal,
    role: params.rol,
  });
  const page = parsePageParam(params.pagina);
  const branches = await listBranchOptions(user);
  if (!branches) return <NoAccess />;
  const readOnly = user.role === "DEMO";
  const isFiltered = Boolean(filters.branchId || filters.role);
  const activeBranches = branches
    .filter((branch) => branch.isActive)
    .map(({ id, name }) => ({ id, name }));

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[HOME_CRUMB, SETTINGS_CRUMB, { label: "Personal" }]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-fg">Personal</h1>
        <CreateStaffButton
          branches={activeBranches}
          disabled={readOnly || activeBranches.length === 0}
        />
      </div>

      {activeBranches.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-card p-6 text-center">
          <p className="font-medium text-fg">No hay sucursales activas.</p>
          <p className="text-sm text-fg-muted">
            Cada cuenta pertenece a una sucursal. Crea una sucursal primero.
          </p>
          {readOnly ? null : (
            <Link
              href="/configuracion/sucursales?nueva=1"
              className={buttonClassName("primary")}
            >
              <PlusIcon className="size-4" />
              Nueva sucursal
            </Link>
          )}
        </section>
      ) : null}

      {/* <Form> de next/form: filtra sin recargar la página y permite mostrar
          el spinner en el botón mientras llegan los resultados. */}
      <Form
        // key: al cambiar los filtros (por ejemplo, con "Limpiar") el formulario
        // se vuelve a montar y sus campos toman los valores de la URL.
        key={JSON.stringify(filters)}
        action="/configuracion/personal"
        className="grid gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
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
        <Select
          id="rol"
          name="rol"
          label="Rol"
          defaultValue={filters.role ?? ""}
        >
          <option value="">Todos</option>
          <option value="ADMIN_SUCURSAL">{ROLE_LABELS.ADMIN_SUCURSAL}</option>
          <option value="TECNICO">{ROLE_LABELS.TECNICO}</option>
        </Select>
        <div className="flex gap-2">
          <FormSubmitButton pendingLabel="Filtrando…">
            <FilterIcon className="size-4" />
            Filtrar
          </FormSubmitButton>
          {isFiltered ? (
            <Link
              href="/configuracion/personal"
              className={buttonClassName("ghost")}
            >
              <XIcon className="size-4" />
              Limpiar
            </Link>
          ) : null}
        </div>
      </Form>

      {/* La key cambia con los filtros y la página: mientras llegan los nuevos
          resultados se muestra el spinner en lugar de la tabla anterior. */}
      <Suspense
        key={JSON.stringify({ ...filters, page })}
        fallback={<TableLoading label="Cargando personal…" />}
      >
        <StaffTable
          user={user}
          filters={filters}
          page={page}
          isFiltered={isFiltered}
          branches={activeBranches}
          readOnly={readOnly}
        />
      </Suspense>
    </div>
  );
}

async function StaffTable({
  user,
  filters,
  page,
  isFiltered,
  branches: activeBranches,
  readOnly,
}: {
  user: SessionUser;
  filters: StaffFilters;
  page: number;
  isFiltered: boolean;
  /** Sucursales activas, para "Cambiar sucursal". */
  branches: BranchChoice[];
  readOnly: boolean;
}) {
  const result = await listStaff(user, filters, page);
  if (!result) return <NoAccess />;
  const staff = result.items;

  return staff.length === 0 ? (
    <section className="rounded-2xl border border-line bg-card p-6 text-center">
      <p className="font-medium text-fg">
        {isFiltered
          ? "No hay personal con esos filtros."
          : "Aún no hay cuentas del personal."}
      </p>
    </section>
  ) : (
    <>
      <div className="hidden md:block">
        <Table>
          <THead>
            <tr>
              <Th>Nombre</Th>
              <Th>Correo</Th>
              <Th>Rol</Th>
              <Th>Sucursal</Th>
              <Th>Estado</Th>
              <Th>
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </THead>
          <TBody>
            {staff.map((member) => (
              <tr key={member.id} className="hover:bg-muted">
                <Td className="font-medium">{member.name}</Td>
                <Td className="text-fg-muted">{member.email}</Td>
                <Td>{ROLE_LABELS[member.role]}</Td>
                <Td>{member.branchName ?? "Sin sucursal"}</Td>
                <Td>
                  <StatusPill
                    active={member.isActive}
                    activeLabel="Activo"
                    inactiveLabel="Desactivado"
                  />
                </Td>
                <Td>
                  <StaffActions
                    member={member}
                    branches={activeBranches}
                    readOnly={readOnly}
                    iconOnly
                  />
                </Td>
              </tr>
            ))}
          </TBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {staff.map((member) => (
          <li
            key={member.id}
            className="flex flex-col gap-1 rounded-xl border border-line bg-card p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-fg">{member.name}</span>
              <StatusPill
                active={member.isActive}
                activeLabel="Activo"
                inactiveLabel="Desactivado"
              />
            </div>
            <p className="text-sm text-fg-muted">{member.email}</p>
            <p className="mb-2 text-sm text-fg-muted">
              {ROLE_LABELS[member.role]} · {member.branchName ?? "Sin sucursal"}
            </p>
            <StaffActions
              member={member}
              branches={activeBranches}
              readOnly={readOnly}
            />
          </li>
        ))}
      </ul>
      <Pagination
        pagination={result.pagination}
        basePath="/configuracion/personal"
        params={{ sucursal: filters.branchId, rol: filters.role }}
        itemsLabel="personas"
      />
    </>
  );
}

function StaffActions({
  member,
  branches,
  readOnly,
  iconOnly = false,
}: {
  member: StaffListItem;
  branches: BranchChoice[];
  readOnly: boolean;
  /** En la tabla: íconos con tooltip. En el celular: botones con texto. */
  iconOnly?: boolean;
}) {
  return (
    <div
      className={iconOnly ? "flex justify-end gap-1" : "flex flex-wrap gap-2"}
    >
      <EditStaffButton
        member={member}
        disabled={readOnly}
        iconOnly={iconOnly}
      />
      <ResetPasswordButton
        member={member}
        disabled={readOnly}
        iconOnly={iconOnly}
      />
      <ChangeStaffBranchButton
        member={member}
        branches={branches.filter((branch) => branch.id !== member.branchId)}
        disabled={readOnly}
        iconOnly={iconOnly}
      />
      {member.isActive ? (
        <ConfirmActionButton
          action={setStaffActiveAction.bind(null, member.id, false)}
          disabled={readOnly}
          icon={iconOnly ? "deactivate" : undefined}
          triggerLabel="Desactivar"
          triggerSrLabel={member.name}
          triggerVariant="ghost"
          title={`¿Desactivar la cuenta de ${member.name}?`}
          description="Ya no podrá iniciar sesión, se cerrarán sus sesiones abiertas y no aparecerá para asignarle órdenes."
          confirmLabel="Desactivar cuenta"
          successMessage={`Se desactivó la cuenta de ${member.name}.`}
          confirmVariant="danger"
        />
      ) : (
        <ConfirmActionButton
          action={setStaffActiveAction.bind(null, member.id, true)}
          disabled={readOnly}
          icon={iconOnly ? "reactivate" : undefined}
          triggerLabel="Reactivar"
          triggerSrLabel={member.name}
          triggerVariant="ghost"
          title={`¿Reactivar la cuenta de ${member.name}?`}
          description="Podrá volver a iniciar sesión con su contraseña."
          confirmLabel="Reactivar cuenta"
          successMessage={`Se reactivó la cuenta de ${member.name}.`}
        />
      )}
    </div>
  );
}

function StaffSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex items-center justify-between">
        <div className="h-8 w-32 animate-pulse rounded bg-muted" />
        <div className="h-11 w-36 animate-pulse rounded-lg bg-muted" />
      </div>
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
