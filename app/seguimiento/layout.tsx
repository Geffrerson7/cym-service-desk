import { BrandLogo } from "@/components/brand/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";

/** Vitrina del cliente: logo, botón de tema y una columna angosta (desde 360 px). */
export default function TrackingLayout({
  children,
}: LayoutProps<"/seguimiento">) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-surface">
      <header className="flex items-center justify-between gap-4 p-4">
        <BrandLogo animated />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 justify-center px-4 pt-4 pb-16 sm:pt-10">
        <div className="flex w-full max-w-md flex-col gap-4">{children}</div>
      </main>
    </div>
  );
}
