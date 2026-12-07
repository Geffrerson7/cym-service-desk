import type { Metadata } from "next";
import { AppVersion } from "@/components/app-version";
import { BrandLogo } from "@/components/brand/brand-logo";
import { CircuitBackdrop } from "@/components/brand/circuit-backdrop";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { isDemoMode } from "@/lib/demo";

import { DemoLoginButton } from "./demo-login-button";
import { LoginForm } from "./login-form";
import { LogoutToast } from "./logout-toast";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <ToastProvider>
      <LogoutToast />
      <div className="relative isolate flex min-h-full flex-1 flex-col bg-surface">
        <CircuitBackdrop />
        <header className="relative flex justify-end p-4">
          <ThemeToggle />
        </header>
        <main className="relative flex flex-1 items-start justify-center px-4 pb-16 sm:items-center">
          <div className="w-full max-w-sm">
            <div className="mb-8 flex justify-center">
              <BrandLogo animated />
            </div>
            <section
              aria-labelledby="login-title"
              className="rounded-2xl border border-line bg-card p-6 shadow-xl shadow-fg/5 sm:p-8"
            >
              <h1
                id="login-title"
                className="mb-1 font-display text-2xl font-semibold text-fg"
              >
                Iniciar sesión
              </h1>
              <p className="mb-6 text-sm text-fg-muted">
                Acceso para el personal de CYM.
              </p>
              <LoginForm />
              {/* Solo en el despliegue de demostración (lo decide el servidor). */}
              {isDemoMode() ? (
                <div className="mt-6">
                  <DemoLoginButton />
                </div>
              ) : null}
            </section>
            <AppVersion className="mt-6 text-center" />
          </div>
        </main>
      </div>
    </ToastProvider>
  );
}
