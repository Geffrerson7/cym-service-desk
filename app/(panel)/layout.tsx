import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { AppVersion } from "@/components/app-version";
import { BrandLogo } from "@/components/brand/brand-logo";
import { LockIcon } from "@/components/icons/action-icons";
import { MobileNav } from "@/components/panel/mobile-nav";
import { NavLinks } from "@/components/panel/nav-links";
import { SidebarToggle } from "@/components/panel/sidebar-toggle";
import { UserMenu } from "@/components/panel/user-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { getNavigation } from "@/lib/navigation";
import { requireUser } from "@/services/auth";

// La estructura (barra lateral, cabecera) se prerenderiza; lo que depende de la
// sesión (menú por rol y datos del usuario) llega detrás de <Suspense>.
export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      <PanelShell>{children}</PanelShell>
    </ToastProvider>
  );
}

function HomeLogoLink() {
  return (
    <Link
      href="/"
      aria-label="Ir al inicio"
      className="inline-flex min-h-11 items-center rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
    >
      <BrandLogo />
    </Link>
  );
}

function PanelShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 bg-surface">
      {/* Barra lateral (tablet y escritorio) */}
      <aside
        id="sidebar"
        className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-card md:flex md:in-data-[sidebar=hidden]:hidden print:hidden"
      >
        <div className="border-b border-line px-4 py-3">
          <HomeLogoLink />
        </div>
        <nav aria-label="Menú principal" className="flex-1 overflow-y-auto p-3">
          <Suspense fallback={<NavSkeleton />}>
            <SidebarNavigation />
          </Suspense>
        </nav>
        {/* Usuario actual y cerrar sesión, al pie de la barra lateral */}
        <div className="flex flex-col gap-2 border-t border-line p-3">
          <Suspense fallback={<SidebarUserSkeleton />}>
            <CurrentUserMenu variant="sidebar" />
          </Suspense>
          <AppVersion className="px-1" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-card print:hidden">
          <Suspense fallback={null}>
            <DemoNotice />
          </Suspense>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            {/* Tablet y escritorio: ocultar o mostrar la barra lateral */}
            <div className="hidden items-center gap-1 md:flex">
              <SidebarToggle />
              {/* Con la barra lateral oculta, el logo pasa a la cabecera */}
              <div className="hidden in-data-[sidebar=hidden]:block">
                <HomeLogoLink />
              </div>
            </div>
            {/* En el celular: botón del menú y logo */}
            <div className="flex items-center gap-1 md:hidden">
              <Suspense
                fallback={
                  <div
                    aria-hidden="true"
                    className="size-11 animate-pulse rounded-lg bg-muted"
                  />
                }
              >
                <MobileNavigation />
              </Suspense>
              <HomeLogoLink />
            </div>
            <div className="ml-auto flex items-center gap-3">
              {/* El usuario va al pie de la barra lateral (y del panel del
                  celular). Solo con la barra lateral oculta vuelve aquí, para
                  que siempre se pueda cerrar sesión. */}
              <div className="hidden md:in-data-[sidebar=hidden]:block">
                <Suspense fallback={<UserMenuSkeleton />}>
                  <CurrentUserMenu />
                </Suspense>
              </div>
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * Aviso fijo para la cuenta DEMO (skill demo-mode): puede recorrer todo, pero
 * cada cambio se rechaza en el servidor y los botones se ven deshabilitados.
 */
async function DemoNotice() {
  const user = await requireUser();
  if (user.role !== "DEMO") return null;
  return (
    <p className="flex items-center justify-center gap-2 bg-accent px-4 py-1.5 text-center text-sm font-medium text-accent-fg">
      <LockIcon className="size-4 shrink-0" />
      Modo demo · solo lectura
    </p>
  );
}

async function CurrentUserMenu({
  variant = "header",
}: {
  variant?: "header" | "sidebar";
}) {
  const user = await requireUser();
  return <UserMenu user={user} variant={variant} />;
}

async function SidebarNavigation() {
  const user = await requireUser();
  return <NavLinks items={getNavigation(user.role)} />;
}

async function MobileNavigation() {
  const user = await requireUser();
  return (
    <MobileNav
      items={getNavigation(user.role)}
      brand={<HomeLogoLink />}
      footer={
        <div className="flex flex-col gap-2">
          <UserMenu user={user} variant="sidebar" />
          <AppVersion className="px-1" />
        </div>
      }
    />
  );
}

function UserMenuSkeleton() {
  return (
    <div className="flex items-center gap-3" aria-hidden="true">
      <div className="hidden h-8 w-36 animate-pulse rounded bg-muted sm:block" />
      <div className="h-11 w-32 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

function SidebarUserSkeleton() {
  return (
    <div className="flex items-center gap-3" aria-hidden="true">
      <div className="size-9 shrink-0 animate-pulse rounded-full bg-muted" />
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="h-3.5 w-28 animate-pulse rounded bg-muted" />
        <div className="h-3 w-20 animate-pulse rounded bg-muted" />
      </div>
      <div className="size-11 shrink-0 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

function NavSkeleton() {
  return (
    <div className="flex flex-col gap-1" aria-hidden="true">
      <div className="mx-3 mb-2 h-3 w-20 animate-pulse rounded bg-muted" />
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
