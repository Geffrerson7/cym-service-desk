import { Logo } from "@/components/brand/logo";

/**
 * El logo sobre fondo claro y sobre fondo oscuro (HU-34, criterio 2), sin
 * importar el tema que use la persona: data-theme en cada bloque fija sus tokens.
 */
export function LogoPreview({
  imageUrl,
  showBrandName,
}: {
  imageUrl: string | null;
  showBrandName: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(["light", "dark"] as const).map((theme) => (
        <figure key={theme} className="flex flex-col gap-1.5">
          <div
            data-theme={theme}
            className="flex min-h-24 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface p-4"
          >
            <Logo imageUrl={imageUrl} showBrandName={showBrandName} />
          </div>
          <figcaption className="text-sm text-fg-muted">
            {theme === "light" ? "Sobre fondo claro" : "Sobre fondo oscuro"}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
