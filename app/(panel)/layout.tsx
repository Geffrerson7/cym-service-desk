import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { NavLinks } from "@/components/panel/nav-links";
import { UserMenu } from "@/components/panel/user-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { getNavigation } from "@/lib/navigation";
import { requireUser } from "@/services/auth";

// La cabecera estática se prerenderiza; lo que depende de la sesión
// (usuario y menú por rol) llega detrás de <Suspense>.
export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-surface">
      <header className="border-b border-line bg-card print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link
            href="/"
            aria-label="Ir al inicio"
            className="inline-flex min-h-11 items-center rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
          >
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            <Suspense fallback={<UserMenuSkeleton />}>
              <CurrentUserMenu />
            </Suspense>
            <ThemeToggle />
          </div>
        </div>
        <nav
          aria-label="Menú principal"
          className="mx-auto max-w-6xl px-4 pb-2"
        >
          <Suspense fallback={<NavSkeleton />}>
            <RoleNavigation />
          </Suspense>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}

async function CurrentUserMenu() {
  const user = await requireUser();
  return <UserMenu user={user} />;
}

async function RoleNavigation() {
  const user = await requireUser();
  return <NavLinks items={getNavigation(user.role)} />;
}

function UserMenuSkeleton() {
  return (
    <div className="flex items-center gap-3" aria-hidden="true">
      <div className="hidden h-8 w-36 animate-pulse rounded bg-muted sm:block" />
      <div className="h-11 w-32 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

function NavSkeleton() {
  return (
    <div className="flex gap-1" aria-hidden="true">
      <div className="h-11 w-20 animate-pulse rounded-lg bg-muted" />
      <div className="h-11 w-24 animate-pulse rounded-lg bg-muted" />
      <div className="h-11 w-20 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
