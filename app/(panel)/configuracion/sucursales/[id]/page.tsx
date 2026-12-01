import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NoAccess } from "@/components/panel/no-access";
import { StatusPill } from "@/components/panel/status-pill";
import { requireUser } from "@/services/auth";
import { getBranch } from "@/services/branches";

import { setBranchActiveAction, updateBranchAction } from "../actions";
import { BranchForm } from "../branch-form";
import { BranchStatusForm } from "../branch-status-form";

export const metadata: Metadata = { title: "Editar sucursal" };

export default function EditBranchPage({
  params,
}: PageProps<"/configuracion/sucursales/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <Link
        href="/configuracion/sucursales"
        className="inline-flex min-h-11 w-fit items-center rounded-lg text-sm font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
      >
        ← Volver a sucursales
      </Link>
      <Suspense fallback={<EditSkeleton />}>
        <EditBranch params={params} />
      </Suspense>
    </div>
  );
}

async function EditBranch({
  params,
}: {
  params: PageProps<"/configuracion/sucursales/[id]">["params"];
}) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const branch = await getBranch(user, id);
  if (!branch)
    return (
      <NoAccess message="La sucursal no existe o no tienes acceso a ella." />
    );
  const readOnly = user.role === "DEMO";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-fg">{branch.name}</h1>
        <StatusPill active={branch.isActive} />
      </div>

      <section
        aria-labelledby="branch-data-title"
        className="rounded-2xl border border-line bg-card p-6"
      >
        <h2 id="branch-data-title" className="mb-4 font-medium text-fg">
          Datos de la sucursal
        </h2>
        <BranchForm
          action={updateBranchAction.bind(null, branch.id)}
          initialValues={{
            name: branch.name,
            prefix: branch.prefix,
            address: branch.address,
            whatsapp: branch.whatsapp,
            openingHours: branch.openingHours,
          }}
          canEditPrefix={branch.canEditPrefix}
          readOnly={readOnly}
          submitLabel="Guardar cambios"
        />
      </section>

      <section
        aria-labelledby="branch-status-title"
        className="rounded-2xl border border-line bg-card p-6"
      >
        <h2 id="branch-status-title" className="mb-2 font-medium text-fg">
          {branch.isActive ? "Desactivar sucursal" : "Reactivar sucursal"}
        </h2>
        <BranchStatusForm
          action={setBranchActiveAction.bind(null, branch.id, !branch.isActive)}
          isActive={branch.isActive}
          readOnly={readOnly}
        />
      </section>
    </>
  );
}

function EditSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="h-96 animate-pulse rounded-2xl bg-muted" />
      <div className="h-32 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
