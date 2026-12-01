import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NoAccess } from "@/components/panel/no-access";
import { buttonClassName } from "@/components/ui/button";
import { requireUser } from "@/services/auth";
import { listBranchOptions } from "@/services/branches";

import { StaffForm } from "../staff-form";

export const metadata: Metadata = { title: "Nueva cuenta" };

export default function NewStaffPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-semibold text-fg">Nueva cuenta</h1>
      <Suspense
        fallback={
          <div
            className="h-[28rem] animate-pulse rounded-2xl bg-muted"
            aria-hidden="true"
          />
        }
      >
        <NewStaff />
      </Suspense>
    </div>
  );
}

async function NewStaff() {
  const user = await requireUser();
  const branches = await listBranchOptions(user);
  if (!branches) return <NoAccess />;
  const activeBranches = branches.filter((branch) => branch.isActive);

  if (activeBranches.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-card p-6 text-center">
        <p className="font-medium text-fg">No hay sucursales activas.</p>
        <p className="mt-1 text-sm text-fg-muted">
          Cada cuenta pertenece a una sucursal. Crea una sucursal primero.
        </p>
        <p className="mt-4">
          <Link
            href="/configuracion/sucursales/nueva"
            className={buttonClassName("primary")}
          >
            Nueva sucursal
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-line bg-card p-6">
      <StaffForm branches={activeBranches} readOnly={user.role === "DEMO"} />
    </section>
  );
}
