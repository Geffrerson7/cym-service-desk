import type { Metadata } from "next";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";

import { LoginForm } from "./login-form";
import { LoginNotice } from "./login-notice";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-surface">
      <header className="flex justify-end p-4">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 sm:items-center">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex justify-center">
            <Logo animated />
          </div>
          <section
            aria-labelledby="login-title"
            className="rounded-2xl border border-line bg-card p-6 sm:p-8"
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
            {/* Lee ?salida=1 en el navegador; el resto de la página sigue siendo estático. */}
            <Suspense fallback={null}>
              <LoginNotice />
            </Suspense>
            <LoginForm />
          </section>
        </div>
      </main>
    </div>
  );
}
