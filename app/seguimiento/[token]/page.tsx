import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { DownloadIcon } from "@/components/icons/action-icons";
import { LogoutIcon } from "@/components/icons/user-icons";
import { PublicStatusBadge } from "@/components/order-status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { formatPEN } from "@/lib/money";
import { TRACKING_ACCESS_COOKIE } from "@/lib/tracking-access";
import { trackingSteps } from "@/lib/tracking-steps";
import { getTrackingView, type PublicOrder } from "@/services/tracking";

import { leaveTrackingAction } from "./actions";
import { BrandQuoteResponse } from "./brand-quote-response";
import { QuoteResponse } from "./quote-response";
import { StatusStepper } from "./status-stepper";
import { TrackingAccessForm } from "./tracking-access-form";

export const metadata: Metadata = {
  title: "Seguimiento de tu equipo",
  // El enlace es privado: no se indexa ni se envía en el Referer.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function TrackingPage({
  params,
}: PageProps<"/seguimiento/[token]">) {
  return (
    <Suspense fallback={<TrackingSkeleton />}>
      <Tracking params={params} />
    </Suspense>
  );
}

async function Tracking({
  params,
}: {
  params: PageProps<"/seguimiento/[token]">["params"];
}) {
  const { token } = await params;
  const access = (await cookies()).get(TRACKING_ACCESS_COOKIE)?.value;
  const view = await getTrackingView(token, access);

  if (view.status === "not-found") {
    return (
      <Card>
        <h1 className="font-display text-2xl font-semibold text-fg">
          No encontramos esta orden
        </h1>
        <p className="text-fg-muted">
          Revisa que el enlace esté completo o pide uno nuevo en la tienda.
        </p>
      </Card>
    );
  }

  if (view.status === "locked") {
    return (
      <Card>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl font-semibold text-fg">
            Consulta el estado de tu equipo
          </h1>
          <p className="text-sm text-fg-muted">
            Por tu seguridad, escribe el DNI o RUC de la persona o empresa que
            dejó el equipo en la tienda.
          </p>
        </div>
        <TrackingAccessForm token={token} />
      </Card>
    );
  }

  return <OrderStatusView order={view.order} token={token} />;
}

function OrderStatusView({
  order,
  token,
}: {
  order: PublicOrder;
  token: string;
}) {
  const whatsappUrl = `https://wa.me/51${order.branch.whatsapp}`;
  return (
    <>
      <Card>
        <div className="flex flex-col gap-1">
          <p className="font-mono text-sm text-fg-muted">
            Orden {order.number}
          </p>
          <h1 className="font-display text-2xl font-semibold text-fg">
            Estado de tu equipo
          </h1>
        </div>
        <div className="self-start">
          <PublicStatusBadge status={order.status} />
        </div>
        <dl className="text-sm">
          <Field label="Equipo">{order.equipment}</Field>
        </dl>
        <div className="border-t border-line pt-4">
          <StatusStepper
            steps={trackingSteps({
              status: order.status,
              receivedOn: order.receivedOn,
              statusNote: order.statusNote,
              quoteResponse:
                order.brandQuote?.response ?? order.quote?.response ?? null,
              quotePreparing: order.quotePreparing,
              quoteFromBrand: order.brandQuote !== null,
            })}
          />
        </div>
      </Card>

      {order.brandQuote ? (
        <BrandQuoteResponse token={token} quote={order.brandQuote} />
      ) : null}

      {order.quote ? (
        <QuoteResponse token={token} quote={order.quote} />
      ) : order.quotePreparing ? (
        <Card>
          <h2 className="text-lg font-semibold text-fg">Tu cotización</h2>
          <p className="text-sm text-fg-muted">
            Estamos preparando la cotización de tu equipo. Vuelve a abrir este
            enlace en unas horas o escríbenos por WhatsApp.
          </p>
        </Card>
      ) : null}

      {order.quote || order.brandQuote ? (
        <Link
          href={`/seguimiento/${token}/cotizacion`}
          className={buttonClassName("secondary", "self-center")}
        >
          <DownloadIcon className="size-4" />
          Descargar o imprimir la cotización
        </Link>
      ) : null}

      {order.amountDueCents !== null ? (
        <Card>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-fg">
              Monto a pagar al recoger
            </h2>
            <p className="font-mono text-xl font-semibold text-fg">
              {formatPEN(order.amountDueCents)}
            </p>
          </div>
          <p className="text-sm text-fg-muted">
            {order.amountDueCents === 0
              ? "No tienes que pagar nada: solo acércate a la sucursal a recoger tu equipo."
              : "Pagas en la sucursal cuando recojas tu equipo."}
          </p>
        </Card>
      ) : null}

      <Card>
        <h2 className="text-lg font-semibold text-fg">Dónde está tu equipo</h2>
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-medium text-fg">{order.branch.name}</p>
          <p className="text-fg-muted">{order.branch.address}</p>
          <p className="text-fg-muted">{order.branch.schedule}</p>
        </div>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-lg font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
        >
          WhatsApp <span className="font-mono">{order.branch.whatsapp}</span>
        </a>
      </Card>

      <form
        action={leaveTrackingAction.bind(null, token)}
        className="self-center"
      >
        <Button type="submit" variant="ghost">
          <LogoutIcon className="size-4" />
          Salir de la consulta
        </Button>
      </form>
    </>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-6">
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="font-medium text-fg">{children}</dd>
    </div>
  );
}

function TrackingSkeleton() {
  return (
    <section
      aria-label="Cargando la consulta"
      className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-6"
    >
      <div className="h-7 w-2/3 animate-pulse rounded bg-muted" />
      <div className="h-4 w-full animate-pulse rounded bg-muted" />
      <div className="h-11 w-full animate-pulse rounded-lg bg-muted" />
    </section>
  );
}
