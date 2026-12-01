import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NoAccess } from "@/components/panel/no-access";
import { StatusPill } from "@/components/panel/status-pill";
import { ROLE_LABELS } from "@/lib/roles";
import { requireUser } from "@/services/auth";
import { listBranchOptions } from "@/services/branches";
import { getStaffMember } from "@/services/staff";

import { changeStaffBranchAction, setStaffActiveAction } from "../actions";
import { ChangeBranchForm, StaffStatusForm } from "../staff-actions-forms";

export const metadata: Metadata = { title: "Cuenta del personal" };

export default function StaffMemberPage({
  params,
}: PageProps<"/configuracion/personal/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <Link
        href="/configuracion/personal"
        className="inline-flex min-h-11 w-fit items-center rounded-lg text-sm font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
      >
        ← Volver al personal
      </Link>
      <Suspense fallback={<MemberSkeleton />}>
        <StaffMember params={params} />
      </Suspense>
    </div>
  );
}

async function StaffMember({
  params,
}: {
  params: PageProps<"/configuracion/personal/[id]">["params"];
}) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const [member, branches] = await Promise.all([
    getStaffMember(user, id),
    listBranchOptions(user),
  ]);
  if (!member || !branches) {
    return (
      <NoAccess message="La cuenta no existe o no tienes acceso a ella." />
    );
  }
  const readOnly = user.role === "DEMO";
  const activeBranches = branches.filter((branch) => branch.isActive);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-fg">{member.name}</h1>
        <StatusPill
          active={member.isActive}
          activeLabel="Activo"
          inactiveLabel="Desactivado"
        />
      </div>

      <section className="rounded-2xl border border-line bg-card p-6">
        <dl className="grid gap-3 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-fg-muted">Correo</dt>
          <dd className="text-fg">{member.email}</dd>
          <dt className="text-fg-muted">Rol</dt>
          <dd className="text-fg">{ROLE_LABELS[member.role]}</dd>
          <dt className="text-fg-muted">Sucursal</dt>
          <dd className="text-fg">{member.branchName ?? "Sin sucursal"}</dd>
          {member.role === "TECNICO" ? (
            <>
              <dt className="text-fg-muted">Órdenes activas</dt>
              <dd className="text-fg">
                {member.activeOrders.length === 0 ? (
                  "Ninguna"
                ) : (
                  <span className="font-mono">
                    {member.activeOrders.join(", ")}
                  </span>
                )}
              </dd>
            </>
          ) : null}
        </dl>
      </section>

      <section
        aria-labelledby="change-branch-title"
        className="rounded-2xl border border-line bg-card p-6"
      >
        <h2 id="change-branch-title" className="mb-1 font-medium text-fg">
          Cambiar de sucursal
        </h2>
        <p className="mb-4 text-sm text-fg-muted">
          Desde el cambio, solo verá y recibirá órdenes de la nueva sucursal.
        </p>
        <ChangeBranchForm
          action={changeStaffBranchAction.bind(null, member.id)}
          branches={activeBranches}
          currentBranchId={member.branchId}
          readOnly={readOnly}
        />
      </section>

      <section
        aria-labelledby="staff-status-title"
        className="rounded-2xl border border-line bg-card p-6"
      >
        <h2 id="staff-status-title" className="mb-2 font-medium text-fg">
          {member.isActive ? "Desactivar cuenta" : "Reactivar cuenta"}
        </h2>
        <StaffStatusForm
          action={setStaffActiveAction.bind(null, member.id, !member.isActive)}
          isActive={member.isActive}
          readOnly={readOnly}
        />
      </section>
    </>
  );
}

function MemberSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="h-36 animate-pulse rounded-2xl bg-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      <div className="h-32 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
