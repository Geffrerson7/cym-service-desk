import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { getNavigation } from "@/lib/navigation";
import { ROLE_LABELS } from "@/lib/roles";
import { requireUser } from "@/services/auth";

export const metadata: Metadata = { title: "Inicio" };

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const user = await requireUser();
  // HU-12, criterio 1: al iniciar sesión, el técnico ve directamente sus órdenes.
  if (user.role === "TECNICO") redirect("/ordenes");
  const shortcuts = getNavigation(user.role).filter(
    (item) => item.href !== "/",
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border border-line bg-card p-6">
        <h1 className="text-2xl font-semibold text-fg">Hola, {user.name}</h1>
        <p className="mt-1 text-fg-muted">
          {ROLE_LABELS[user.role]}
          {user.branchName ? ` · Sucursal ${user.branchName}` : null}
        </p>
      </section>

      <section aria-labelledby="shortcuts-title">
        <h2
          id="shortcuts-title"
          className="mb-3 text-sm font-medium text-fg-muted"
        >
          Accesos rápidos
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shortcuts.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="flex min-h-11 items-center rounded-xl border border-line bg-card px-4 py-4 font-medium text-fg hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-24 animate-pulse rounded-2xl bg-muted" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-14 animate-pulse rounded-xl bg-muted" />
        <div className="h-14 animate-pulse rounded-xl bg-muted" />
        <div className="h-14 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}
