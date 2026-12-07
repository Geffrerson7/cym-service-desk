import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand/brand-logo";
import { buttonClassName } from "@/components/ui/button";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center gap-6 bg-surface px-4 py-16 text-center">
      <BrandLogo />
      <div>
        <p className="font-mono text-sm text-fg-muted">404</p>
        <h1 className="mt-1 text-2xl font-semibold text-fg">
          No encontramos esta página
        </h1>
        <p className="mt-2 text-fg-muted">
          Es posible que el enlace esté mal escrito o que la página ya no
          exista.
        </p>
      </div>
      <Link href="/" className={buttonClassName("primary")}>
        Volver al inicio
      </Link>
    </main>
  );
}
