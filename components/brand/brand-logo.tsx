import { connection } from "next/server";
import { Suspense } from "react";

import { getBrand } from "@/services/brand";

import { Logo } from "./logo";

type BrandLogoProps = {
  className?: string;
  animated?: boolean;
};

/**
 * Logo de la empresa con la marca configurada (HU-34). La lectura usa
 * "use cache" (etiqueta "brand"), pero espera a la petición: así el build no
 * consulta la base. Mientras carga se ve un esqueleto del mismo tamaño.
 */
export function BrandLogo(props: BrandLogoProps) {
  return (
    <Suspense fallback={<LogoSkeleton className={props.className} />}>
      <ConfiguredLogo {...props} />
    </Suspense>
  );
}

async function ConfiguredLogo({ className, animated }: BrandLogoProps) {
  await connection();
  const brand = await getBrand();
  return (
    <Logo
      className={className}
      animated={animated}
      imageUrl={brand.logoUrl}
      showBrandName={brand.showBrandName}
    />
  );
}

function LogoSkeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-10 w-40 animate-pulse rounded-lg bg-muted ${className ?? ""}`}
    />
  );
}
