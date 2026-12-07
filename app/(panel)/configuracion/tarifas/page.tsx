import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";

import { NoAccess } from "@/components/panel/no-access";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { HOME_CRUMB, SETTINGS_CRUMB } from "@/lib/breadcrumbs";
import { formatLimaDateTime } from "@/lib/dates";
import { centsToDecimalString, formatPEN } from "@/lib/money";
import { requireUser } from "@/services/auth";
import { getTariffSettings, RECENT_CHANGES } from "@/services/settings";

import { EditTariffsButton } from "./tariffs-dialog";

export const metadata: Metadata = { title: "Tarifas" };

export default function TariffsPage() {
  return (
    <Suspense fallback={<TariffsSkeleton />}>
      <Tariffs />
    </Suspense>
  );
}

/**
 * Tarifas globales (HU-25): las mismas para todas las sucursales.
 * Solo el ADMIN_GENERAL las cambia; DEMO las ve en solo lectura.
 */
async function Tariffs() {
  const user = await requireUser();
  const view = await getTariffSettings(user);
  if (!view) return <NoAccess />;
  const { tariffs, recentChanges } = view;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Breadcrumbs items={[HOME_CRUMB, SETTINGS_CRUMB, { label: "Tarifas" }]} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-fg">Tarifas</h1>
        <p className="text-sm text-fg-muted">
          Se aplican en todas las sucursales. Un cambio vale para los cobros que
          se calculen desde ese momento; los ajustes hechos en una orden se
          mantienen.
        </p>
      </div>

      <section className="flex flex-col gap-5 rounded-2xl border border-line bg-card p-5">
        <h2 className="text-base font-semibold text-fg">Valores vigentes</h2>
        <dl className="grid gap-5 sm:grid-cols-3">
          <Value
            label="Tarifa mínima de diagnóstico"
            help="Se cobra si el cliente rechaza la cotización o el equipo no tiene solución."
          >
            {formatPEN(tariffs.minDiagnosisFeeCents)}
          </Value>
          <Value
            label="Monto de gestión de garantía"
            help="Se cobra si la marca dictamina falla de usuario o envía una cotización externa."
          >
            {formatPEN(tariffs.managementFeeCents)}
          </Value>
          <Value
            label="Garantía de servicio"
            help="Días desde la entrega en que un reingreso por la misma falla no paga diagnóstico ni mano de obra."
          >
            {tariffs.serviceWarrantyDays === 1
              ? "1 día"
              : `${tariffs.serviceWarrantyDays} días`}
          </Value>
        </dl>
        <EditTariffsButton
          current={{
            minDiagnosisFee: centsToDecimalString(tariffs.minDiagnosisFeeCents),
            managementFee: centsToDecimalString(tariffs.managementFeeCents),
            serviceWarrantyDays: String(tariffs.serviceWarrantyDays),
          }}
          disabled={user.role === "DEMO"}
        />
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-fg">Últimos cambios</h2>
          <p className="text-sm text-fg-muted">
            Los {RECENT_CHANGES} cambios más recientes, con quién y cuándo los
            hizo.
          </p>
        </div>
        {recentChanges.length === 0 ? (
          <p className="text-sm text-fg-muted">
            Aún no se han cambiado las tarifas: rigen los valores iniciales.
          </p>
        ) : (
          <ol className="flex flex-col divide-y divide-line">
            {recentChanges.map((change) => (
              <li key={change.id} className="flex flex-col gap-1 py-3">
                <p className="text-sm text-fg-muted">
                  <time dateTime={change.createdAt.toISOString()}>
                    {formatLimaDateTime(change.createdAt)}
                  </time>{" "}
                  · {change.actorName}
                </p>
                <ul className="flex flex-col gap-0.5 text-fg">
                  {change.detail.split(" / ").map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Value({
  label,
  help,
  children,
}: {
  label: string;
  help: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="font-mono text-xl font-semibold text-fg">{children}</dd>
      <dd className="text-sm text-fg-muted">{help}</dd>
    </div>
  );
}

function TariffsSkeleton() {
  return (
    <div className="flex max-w-3xl flex-col gap-6" aria-hidden="true">
      <div className="h-8 w-32 animate-pulse rounded bg-muted" />
      <div className="h-48 animate-pulse rounded-2xl bg-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
