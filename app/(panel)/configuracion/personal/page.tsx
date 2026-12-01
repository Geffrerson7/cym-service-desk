import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NoAccess } from "@/components/panel/no-access";
import { StatusPill } from "@/components/panel/status-pill";
import { Button, buttonClassName } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { ROLE_LABELS } from "@/lib/roles";
import { staffFiltersSchema } from "@/lib/schemas/staff";
import { requireUser } from "@/services/auth";
import { listBranchOptions } from "@/services/branches";
import { listStaff } from "@/services/staff";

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
  const [staff, branches] = await Promise.all([
    listStaff(user, filters),
    listBranchOptions(user),
  ]);
  if (!staff || !branches) return <NoAccess />;
  const readOnly = user.role === "DEMO";
  const isFiltered = Boolean(filters.branchId || filters.role);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-fg">Personal</h1>
        {readOnly ? (
          <Button disabled>Nueva cuenta</Button>
        ) : (
          <Link
            href="/configuracion/personal/nueva"
            className={buttonClassName("primary")}
          >
            Nueva cuenta
          </Link>
        )}
      </div>

      <form
        method="get"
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
          <Button type="submit" variant="secondary">
            Filtrar
          </Button>
          {isFiltered ? (
            <Link
              href="/configuracion/personal"
              className={buttonClassName("ghost")}
            >
              Limpiar
            </Link>
          ) : null}
        </div>
      </form>

      {staff.length === 0 ? (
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
                    <Td className="text-right">
                      <Link
                        href={`/configuracion/personal/${member.id}`}
                        className="inline-flex min-h-11 items-center rounded-lg px-2 font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
                      >
                        {readOnly ? "Ver" : "Gestionar"}
                        <span className="sr-only"> {member.name}</span>
                      </Link>
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            {staff.map((member) => (
              <li key={member.id}>
                <Link
                  href={`/configuracion/personal/${member.id}`}
                  className="flex flex-col gap-1 rounded-xl border border-line bg-card p-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium text-fg">{member.name}</span>
                    <StatusPill
                      active={member.isActive}
                      activeLabel="Activo"
                      inactiveLabel="Desactivado"
                    />
                  </span>
                  <span className="text-sm text-fg-muted">{member.email}</span>
                  <span className="text-sm text-fg-muted">
                    {ROLE_LABELS[member.role]} ·{" "}
                    {member.branchName ?? "Sin sucursal"}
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
