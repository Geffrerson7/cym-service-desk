import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NoAccess } from "@/components/panel/no-access";
import { StatusPill } from "@/components/panel/status-pill";
import { Button, buttonClassName } from "@/components/ui/button";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { requireUser } from "@/services/auth";
import { listBranches } from "@/services/branches";

export const metadata: Metadata = { title: "Sucursales" };

export default function BranchesPage() {
  return (
    <Suspense fallback={<BranchesSkeleton />}>
      <Branches />
    </Suspense>
  );
}

async function Branches() {
  const user = await requireUser();
  const branches = await listBranches(user);
  if (!branches) return <NoAccess />;
  const readOnly = user.role === "DEMO";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-fg">Sucursales</h1>
        {readOnly ? (
          <Button disabled>Nueva sucursal</Button>
        ) : (
          <Link
            href="/configuracion/sucursales/nueva"
            className={buttonClassName("primary")}
          >
            Nueva sucursal
          </Link>
        )}
      </div>

      {branches.length === 0 ? (
        <section className="rounded-2xl border border-line bg-card p-6 text-center">
          <p className="font-medium text-fg">Aún no hay sucursales.</p>
          <p className="mt-1 text-sm text-fg-muted">
            Registra la primera para empezar a recibir órdenes.
          </p>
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
                  <Th>Dirección</Th>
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
                    <Td className="text-fg-muted">{branch.address}</Td>
                    <Td>
                      <StatusPill active={branch.isActive} />
                    </Td>
                    <Td className="text-right font-mono">
                      {branch.staffCount}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/configuracion/sucursales/${branch.id}`}
                        className="inline-flex min-h-11 items-center rounded-lg px-2 font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
                      >
                        {readOnly ? "Ver" : "Editar"}
                        <span className="sr-only"> {branch.name}</span>
                      </Link>
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          </div>

          {/* Celular */}
          <ul className="flex flex-col gap-3 md:hidden">
            {branches.map((branch) => (
              <li key={branch.id}>
                <Link
                  href={`/configuracion/sucursales/${branch.id}`}
                  className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium text-fg">{branch.name}</span>
                    <span className="font-mono text-sm text-fg-muted">
                      {branch.prefix}
                    </span>
                  </span>
                  <span className="text-sm text-fg-muted">
                    {branch.address}
                  </span>
                  <span className="flex items-center justify-between gap-2 text-sm text-fg-muted">
                    <StatusPill active={branch.isActive} />
                    <span>
                      {branch.staffCount}{" "}
                      {branch.staffCount === 1 ? "persona" : "personas"}
                    </span>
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
