import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { NoAccess } from "@/components/panel/no-access";
import { PrintActions } from "@/components/print-actions";
import { QuoteSheet, QuoteSheetToolbar } from "@/components/quote/quote-sheet";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClassName } from "@/components/ui/button";
import { HOME_CRUMB, ordersCrumb } from "@/lib/breadcrumbs";
import { qrSvg } from "@/lib/qr";
import { appOrigin } from "@/lib/request";
import { requireUser } from "@/services/auth";
import { ORDER_NO_ACCESS } from "@/services/authorization";
import { getStaffQuoteDocument } from "@/services/quote-document";

export const metadata: Metadata = { title: "Imprimir cotización" };

/**
 * Cotización imprimible para el personal (decisión del cliente posterior a
 * docs/): una hoja A4 para imprimir o guardar como PDF y enviar al cliente.
 */
export default function PrintQuotePage({
  params,
}: PageProps<"/ordenes/[id]/cotizacion">) {
  return (
    <Suspense
      fallback={
        <div
          aria-hidden="true"
          className="mx-auto h-[40rem] max-w-3xl animate-pulse rounded-2xl bg-muted"
        />
      }
    >
      <StaffQuote params={params} />
    </Suspense>
  );
}

async function StaffQuote({
  params,
}: {
  params: PageProps<"/ordenes/[id]/cotizacion">["params"];
}) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const result = await getStaffQuoteDocument(user, id);
  if (result.status === "not_found") notFound();
  if (result.status === "forbidden") {
    return <NoAccess message={ORDER_NO_ACCESS} />;
  }
  const { document } = result;
  const breadcrumbs = (
    <Breadcrumbs
      items={[
        HOME_CRUMB,
        ordersCrumb(user.role),
        { label: document.orderNumber, href: `/ordenes/${result.orderId}` },
        { label: "Cotización en PDF" },
      ]}
    />
  );
  // En el celular, el regreso lo dan las migas (← TRU-000123).
  const backLink = (
    <div className="hidden md:block">
      <Link
        href={`/ordenes/${result.orderId}?pestana=trabajo`}
        className={buttonClassName("ghost")}
      >
        <span aria-hidden="true">←</span> Volver a la orden
      </Link>
    </div>
  );

  if (!document.storeQuote && !document.brandQuote) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        {breadcrumbs}
        <QuoteSheetToolbar>{backLink}</QuoteSheetToolbar>
        <section className="rounded-2xl border border-line bg-card p-6 text-center">
          <p className="font-medium text-fg">
            La orden {document.orderNumber} aún no tiene una cotización.
          </p>
        </section>
      </div>
    );
  }

  const url = result.trackingPath
    ? `${appOrigin(await headers())}${result.trackingPath}`
    : null;
  const tracking = url ? { url, qrSvg: await qrSvg(url) } : null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      {breadcrumbs}
      <QuoteSheetToolbar>
        {backLink}
        <PrintActions documentTitle={`${document.orderNumber} · Cotización`} />
      </QuoteSheetToolbar>
      <QuoteSheet document={document} tracking={tracking} />
    </div>
  );
}
