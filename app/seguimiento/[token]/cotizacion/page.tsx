import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { PrintActions } from "@/components/print-actions";
import { QuoteSheet, QuoteSheetToolbar } from "@/components/quote/quote-sheet";
import { buttonClassName } from "@/components/ui/button";
import { trackingPath } from "@/lib/order-number";
import { qrSvg } from "@/lib/qr";
import { appOrigin } from "@/lib/request";
import { TRACKING_ACCESS_COOKIE } from "@/lib/tracking-access";
import { getPublicQuoteDocument } from "@/services/quote-document";

export const metadata: Metadata = {
  title: "Tu cotización",
  // El enlace es privado: no se indexa ni se envía en el Referer.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Cotización imprimible del cliente (decisión del cliente posterior a docs/):
 * la misma cookie firmada de la consulta; sin ella vuelve a pedir el DNI o RUC.
 */
export default function PublicQuotePage({
  params,
}: PageProps<"/seguimiento/[token]/cotizacion">) {
  return (
    <Suspense
      fallback={
        <div
          aria-hidden="true"
          className="h-[36rem] animate-pulse rounded-2xl bg-muted"
        />
      }
    >
      <PublicQuote params={params} />
    </Suspense>
  );
}

async function PublicQuote({
  params,
}: {
  params: PageProps<"/seguimiento/[token]/cotizacion">["params"];
}) {
  const { token } = await params;
  const access = (await cookies()).get(TRACKING_ACCESS_COOKIE)?.value;
  const result = await getPublicQuoteDocument(token, access);
  if (result.status === "not-found") notFound();
  const consultation = trackingPath(token);
  // Sin acceso (o con el acceso vencido), la consulta vuelve a pedir el DNI o RUC.
  if (result.status === "locked") redirect(consultation);
  const { document } = result;

  const backLink = (
    <Link href={consultation} className={buttonClassName("ghost")}>
      <span aria-hidden="true">←</span> Volver a la consulta
    </Link>
  );

  if (!document.storeQuote && !document.brandQuote) {
    return (
      <>
        <QuoteSheetToolbar>{backLink}</QuoteSheetToolbar>
        <section className="rounded-2xl border border-line bg-card p-6 text-center">
          <p className="font-medium text-fg">
            Tu orden aún no tiene una cotización para imprimir.
          </p>
        </section>
      </>
    );
  }

  const url = `${appOrigin(await headers())}${consultation}`;
  return (
    <>
      <QuoteSheetToolbar>
        {backLink}
        <PrintActions documentTitle={`${document.orderNumber} · Cotización`} />
      </QuoteSheetToolbar>
      <QuoteSheet
        document={document}
        tracking={{ url, qrSvg: await qrSvg(url) }}
      />
    </>
  );
}
