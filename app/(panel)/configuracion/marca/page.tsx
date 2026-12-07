import type { Metadata } from "next";
import { Suspense } from "react";

import { ConfirmActionButton } from "@/components/panel/confirm-action-button";
import { NoAccess } from "@/components/panel/no-access";
import { formatLimaDateTime } from "@/lib/dates";
import { LOGO_REQUIREMENTS } from "@/lib/image-validation";
import { requireUser } from "@/services/auth";
import { getBrandSettings, RECENT_BRAND_CHANGES } from "@/services/brand";

import { restoreLogoAction } from "./actions";
import { ChangeLogoButton, ShowBrandNameToggle } from "./brand-controls";
import { LogoPreview } from "./logo-preview";

export const metadata: Metadata = { title: "Marca" };

export default function BrandPage() {
  return (
    <Suspense fallback={<BrandSkeleton />}>
      <Brand />
    </Suspense>
  );
}

/**
 * Marca de la empresa (HU-34): la misma para todas las sucursales.
 * Solo el ADMIN_GENERAL la cambia; DEMO la ve en solo lectura.
 */
async function Brand() {
  const user = await requireUser();
  const view = await getBrandSettings(user);
  if (!view) return <NoAccess />;
  const readOnly = user.role === "DEMO";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-fg">Marca</h1>
        <p className="text-sm text-fg-muted">
          Se aplica en todas las sucursales: en la cabecera, en el inicio de
          sesión, en la consulta del cliente y en la orden impresa (en blanco y
          negro).
        </p>
      </div>

      <section className="flex flex-col gap-5 rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-fg">Logo</h2>
          <p className="text-sm text-fg-muted">
            {view.hasCustomLogo
              ? "Se usa el logo de la empresa."
              : "Se usa el logo predeterminado del sistema."}{" "}
            Para cambiarlo, sube una imagen {LOGO_REQUIREMENTS}
          </p>
        </div>

        <LogoPreview
          imageUrl={view.logoUrl}
          showBrandName={view.showBrandName}
        />

        <ShowBrandNameToggle checked={view.showBrandName} disabled={readOnly} />
        {!view.hasCustomLogo ? (
          <p className="text-sm text-fg-muted">
            Con el logo predeterminado el nombre siempre se muestra.
          </p>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <ChangeLogoButton
            showBrandName={view.showBrandName}
            disabled={readOnly}
          />
          {view.hasCustomLogo ? (
            <ConfirmActionButton
              action={restoreLogoAction}
              triggerLabel="Restaurar logo predeterminado"
              title="Restaurar logo predeterminado"
              description="Se volverá a usar el logo original del sistema en todas las sucursales y se borrará el logo actual."
              confirmLabel="Restaurar"
              successMessage="Se restauró el logo predeterminado."
              disabled={readOnly}
            />
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-fg">Últimos cambios</h2>
          <p className="text-sm text-fg-muted">
            Los {RECENT_BRAND_CHANGES} cambios más recientes, con quién y cuándo
            los hizo.
          </p>
        </div>
        {view.recentChanges.length === 0 ? (
          <p className="text-sm text-fg-muted">
            Aún no se ha cambiado la marca: se usa la predeterminada.
          </p>
        ) : (
          <ol className="flex flex-col divide-y divide-line">
            {view.recentChanges.map((change) => (
              <li key={change.id} className="flex flex-col gap-1 py-3">
                <p className="text-sm text-fg-muted">
                  <time dateTime={change.createdAt.toISOString()}>
                    {formatLimaDateTime(change.createdAt)}
                  </time>{" "}
                  · {change.actorName}
                </p>
                <p className="text-fg">{change.detail}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function BrandSkeleton() {
  return (
    <div className="flex max-w-3xl flex-col gap-6" aria-hidden="true">
      <div className="h-8 w-32 animate-pulse rounded bg-muted" />
      <div className="h-72 animate-pulse rounded-2xl bg-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
