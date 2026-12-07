import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";

import { Avatar } from "@/components/panel/avatar";
import { NoAccess } from "@/components/panel/no-access";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { HOME_CRUMB, SETTINGS_CRUMB } from "@/lib/breadcrumbs";
import { AVATAR_HINT } from "@/lib/image-validation";
import { ROLE_LABELS } from "@/lib/roles";
import { requireUser } from "@/services/auth";
import { canViewGlobalSettings } from "@/services/authorization";

import {
  ChangePasswordButton,
  ChangePhotoButton,
  EditAccountButton,
} from "./account-dialogs";

export const metadata: Metadata = { title: "Cuenta" };

export default function AccountPage() {
  return (
    <Suspense fallback={<AccountSkeleton />}>
      <Account />
    </Suspense>
  );
}

/**
 * Propia cuenta del ADMIN_GENERAL: foto, nombre, correo y contraseña.
 * DEMO la ve en solo lectura; los demás roles no tienen acceso.
 */
async function Account() {
  const user = await requireUser();
  if (!canViewGlobalSettings(user.role)) return <NoAccess />;
  const readOnly = user.role === "DEMO";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Breadcrumbs items={[HOME_CRUMB, SETTINGS_CRUMB, { label: "Cuenta" }]} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-fg">Cuenta</h1>
        <p className="text-sm text-fg-muted">
          Tus datos para iniciar sesión y tu foto de perfil.
        </p>
      </div>

      <Card title="Foto de perfil">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={user.name} url={user.avatarUrl} size="lg" />
          <div className="flex flex-col items-start gap-2">
            <ChangePhotoButton
              name={user.name}
              avatarUrl={user.avatarUrl}
              disabled={readOnly}
            />
            <p className="text-sm text-fg-muted">{AVATAR_HINT}</p>
          </div>
        </div>
      </Card>

      <Card title="Datos de la cuenta">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre">{user.name}</Field>
          <Field label="Correo (para iniciar sesión)">{user.email}</Field>
          <Field label="Rol">{ROLE_LABELS[user.role]}</Field>
        </dl>
        <EditAccountButton
          account={{ name: user.name, email: user.email }}
          disabled={readOnly}
        />
      </Card>

      <Card title="Contraseña">
        <p className="text-sm text-fg-muted">
          Al cambiarla se cierran tus sesiones abiertas en otros equipos.
        </p>
        <ChangePasswordButton disabled={readOnly} />
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
      <h2 className="text-base font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="break-all text-fg">{children}</dd>
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div className="flex max-w-3xl flex-col gap-6" aria-hidden="true">
      <div className="h-8 w-32 animate-pulse rounded bg-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      <div className="h-28 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
