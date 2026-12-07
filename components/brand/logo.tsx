import Image from "next/image";

import { LogoMark } from "./logo-mark";

type LogoProps = {
  className?: string;
  /** Dibuja el isotipo al montarse (solo en la vitrina y con el logo predeterminado). */
  animated?: boolean;
  /**
   * URL firmada del logo propio (HU-34), generada en el servidor.
   * null o sin indicar = isotipo "Señal".
   */
  imageUrl?: string | null;
  /** Muestra "CyM · COMPUTADORAS E INGENIERÍA" junto a la imagen. */
  showBrandName?: boolean;
};

export const BRAND_ALT = "CYM Computadoras e Ingeniería";

/**
 * Logotipo completo: isotipo "Señal" (o el logo propio) + "CyM" +
 * "COMPUTADORAS E INGENIERÍA" como texto. Nunca construye URLs: las recibe.
 */
export function Logo({
  className,
  animated = false,
  imageUrl = null,
  showBrandName = true,
}: LogoProps) {
  return (
    <span
      className={`inline-flex items-center gap-3 text-fg ${className ?? ""}`}
    >
      {imageUrl ? (
        <Image
          src={imageUrl}
          // Con el nombre visible, la imagen es decorativa para no repetirlo.
          alt={showBrandName ? "" : BRAND_ALT}
          width={480}
          height={80}
          // La URL ya viene optimizada y firmada por Cloudinary.
          unoptimized
          className="h-10 w-auto max-w-48 shrink-0 object-contain print:grayscale"
        />
      ) : (
        <LogoMark className="h-10 w-auto shrink-0" animated={animated} />
      )}
      {showBrandName || !imageUrl ? (
        <span className="flex flex-col leading-none">
          <span className="font-display text-2xl font-bold tracking-tight">
            CyM
          </span>
          <span className="mt-1 text-[0.625rem] font-medium tracking-[0.18em] text-fg-muted">
            COMPUTADORAS E INGENIERÍA
          </span>
        </span>
      ) : null}
    </span>
  );
}
