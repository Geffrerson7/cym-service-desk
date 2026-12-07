import Image from "next/image";

import { LogoMark } from "@/components/brand/logo-mark";

/**
 * El ícono en tamaño de pestaña del navegador (16 px) y de pantalla de inicio
 * del celular (60 px), HU-35 criterio 2. Sin ícono propio se ve el
 * predeterminado: "Señal" sobre grafito, igual que app/icon.tsx.
 */
export function IconPreview({ imageUrl }: { imageUrl: string | null }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <figure className="flex flex-col gap-1.5">
        <div className="flex min-h-24 items-end overflow-hidden rounded-xl border border-line bg-muted px-4 pt-4">
          <div className="flex h-10 w-full max-w-56 items-center gap-2 rounded-t-lg bg-card px-3">
            <AppIcon imageUrl={imageUrl} size="tab" />
            <span className="truncate text-xs text-fg">
              Inicio | CYM Servicio Técnico
            </span>
          </div>
        </div>
        <figcaption className="text-sm text-fg-muted">
          Pestaña del navegador
        </figcaption>
      </figure>
      <figure className="flex flex-col gap-1.5">
        <div className="flex min-h-24 items-center justify-center rounded-xl border border-line bg-muted p-4">
          <div className="flex w-16 flex-col items-center gap-1">
            <AppIcon imageUrl={imageUrl} size="home" />
            <span className="text-xs text-fg">CYM</span>
          </div>
        </div>
        <figcaption className="text-sm text-fg-muted">
          Pantalla de inicio del celular
        </figcaption>
      </figure>
    </div>
  );
}

// Clases completas y literales (Tailwind no detecta clases concatenadas).
const SIZES = {
  tab: { box: "size-4 rounded-[4px]", mark: "size-3", px: 16 },
  home: { box: "size-15 rounded-[22%]", mark: "size-10", px: 60 },
} as const;

function AppIcon({
  imageUrl,
  size,
}: {
  imageUrl: string | null;
  size: keyof typeof SIZES;
}) {
  const { box, mark, px } = SIZES[size];
  // En el celular iOS rellena la transparencia: se muestra sobre grafito.
  const solid = size === "home" || !imageUrl;
  return (
    <span
      data-theme={solid ? "dark" : undefined}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${box} ${solid ? "bg-surface text-fg" : ""}`}
    >
      {imageUrl ? (
        <Image
          src={imageUrl}
          alt=""
          width={px}
          height={px}
          // URL firmada por Cloudinary o vista previa local (blob:).
          unoptimized
          className="size-full object-cover"
        />
      ) : (
        <LogoMark variant="compact" className={mark} />
      )}
    </span>
  );
}
