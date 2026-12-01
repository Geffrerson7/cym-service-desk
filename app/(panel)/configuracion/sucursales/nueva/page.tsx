import type { Metadata } from "next";
import { Suspense } from "react";

import { NoAccess } from "@/components/panel/no-access";
import { requireUser } from "@/services/auth";
import { canViewGlobalSettings } from "@/services/authorization";

import { createBranchAction } from "../actions";
import { BranchForm } from "../branch-form";

export const metadata: Metadata = { title: "Nueva sucursal" };

export default function NewBranchPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-semibold text-fg">Nueva sucursal</h1>
      <Suspense fallback={<FormSkeleton />}>
        <NewBranch />
      </Suspense>
    </div>
  );
}

async function NewBranch() {
  const user = await requireUser();
  if (!canViewGlobalSettings(user.role)) return <NoAccess />;

  return (
    <section className="rounded-2xl border border-line bg-card p-6">
      <BranchForm
        action={createBranchAction}
        readOnly={user.role === "DEMO"}
        submitLabel="Crear sucursal"
      />
    </section>
  );
}

function FormSkeleton() {
  return (
    <div
      className="h-96 animate-pulse rounded-2xl bg-muted"
      aria-hidden="true"
    />
  );
}
