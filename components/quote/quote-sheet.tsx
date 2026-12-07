import type { ReactNode } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { formatPEN } from "@/lib/money";
import { describeQuoteResponse } from "@/lib/quote";
import type {
  BrandQuoteDocument,
  QuoteDocument,
  StoreQuoteDocument,
} from "@/services/quote-document";

/**
 * Cotización en una hoja A4 (se imprime o se guarda como PDF desde el
 * navegador). Sale en tema claro, sin fondos de color: las marcas
 * "recomendada" y "elegida" van en texto. La usan el personal y el cliente.
 */
export function QuoteSheet({
  document,
  tracking,
}: {
  document: QuoteDocument;
  /** Enlace y QR (SVG generado en el servidor) de la consulta; null sin enlace. */
  tracking: { url: string; qrSvg: string } | null;
}) {
  const { storeQuote, brandQuote } = document;
  const pending =
    storeQuote?.response === "PENDING" || brandQuote?.response === "PENDING";

  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-6 text-sm text-fg print:rounded-none print:border-0 print:p-0 print:text-xs">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-3">
        <div className="flex flex-col gap-2">
          <BrandLogo />
          <div className="text-xs text-fg-muted">
            <p className="font-medium text-fg">{document.branch.name}</p>
            <p>{document.branch.address}</p>
            <p>WhatsApp {document.branch.whatsapp}</p>
            <p>{document.branch.schedule}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <p className="text-xs tracking-wide text-fg-muted uppercase">
            Cotización
          </p>
          <p className="font-mono text-xl font-semibold">
            {document.orderNumber}
          </p>
          {storeQuote ? <p>Emitida el {storeQuote.issuedOn}</p> : null}
        </div>
      </header>

      <section className="flex break-inside-avoid flex-col gap-1">
        {document.customer ? (
          <p>
            <span className="text-fg-muted">
              {document.customer.nameLabel}:{" "}
            </span>
            {document.customer.name} · {document.customer.documentType}{" "}
            {document.customer.documentNumber}
          </p>
        ) : null}
        <p>
          <span className="text-fg-muted">Equipo: </span>
          {document.equipment}
        </p>
      </section>

      {storeQuote ? (
        <StoreQuoteSection
          quote={storeQuote}
          title={brandQuote ? "Cotización de la tienda" : "Detalle"}
        />
      ) : null}

      {brandQuote ? <BrandQuoteSection quote={brandQuote} /> : null}

      {tracking ? (
        <section className="flex break-inside-avoid items-center gap-4 rounded-lg border border-line p-3">
          <div
            role="img"
            aria-label="Código QR del enlace de seguimiento"
            className="size-28 shrink-0 print:size-[3cm] [&>svg]:size-full"
            // SVG generado en el servidor a partir de nuestro propio enlace.
            dangerouslySetInnerHTML={{ __html: tracking.qrSvg }}
          />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-medium">
              {pending
                ? "Aprueba o rechaza la cotización desde tu celular"
                : "Consulta el estado de tu equipo"}
            </p>
            <p className="text-fg-muted">
              Escanea el código o abre este enlace y escribe tu DNI o RUC:
            </p>
            <p className="font-mono text-xs break-all">{tracking.url}</p>
          </div>
        </section>
      ) : null}

      <p className="text-xs text-fg-muted">
        Montos en soles (S/). Esta cotización no es un comprobante de pago.
      </p>
    </article>
  );
}

function StoreQuoteSection({
  quote,
  title,
}: {
  quote: StoreQuoteDocument;
  title: string;
}) {
  const hasChoices = quote.items.some((item) => item.options.length > 1);
  return (
    <section className="flex flex-col gap-2">
      <SectionTitle
        title={title}
        status={describeQuoteResponse(quote.response, quote.respondedOn)}
      />
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-fg text-left text-xs text-fg-muted">
            <th scope="col" className="py-1.5 pr-4 font-medium">
              Concepto
            </th>
            <th scope="col" className="py-1.5 text-right font-medium">
              Precio
            </th>
          </tr>
        </thead>
        {quote.items.map((item) => (
          <tbody
            key={item.id}
            className="break-inside-avoid border-b border-line"
          >
            <tr>
              <td className="py-1.5 pr-4 align-top">
                <span className="text-fg-muted">
                  {item.type === "SERVICE" ? "Servicio" : "Repuesto"} ·{" "}
                </span>
                {item.description}
                {item.options.length === 1 && item.options[0]?.description ? (
                  <span className="text-fg-muted">
                    {" "}
                    ({item.options[0].description})
                  </span>
                ) : null}
              </td>
              <td className="py-1.5 text-right align-top font-mono">
                {item.options.length === 1
                  ? formatPEN(item.options[0]?.priceCents ?? 0)
                  : null}
              </td>
            </tr>
            {item.options.length > 1
              ? item.options.map((option) => (
                  <tr key={option.id}>
                    <td className="py-1 pr-4 pl-4 align-top">
                      {option.description ?? "Opción"}
                      <OptionMarks
                        recommended={option.isRecommended}
                        selected={option.isSelected}
                      />
                    </td>
                    <td className="py-1 text-right align-top font-mono">
                      {formatPEN(option.priceCents)}
                    </td>
                  </tr>
                ))
              : null}
          </tbody>
        ))}
      </table>
      <TotalRow
        label={
          quote.approvedTotalCents !== null
            ? "Total aprobado (con las opciones elegidas)"
            : hasChoices
              ? "Total (con las opciones recomendadas)"
              : "Total"
        }
        cents={quote.approvedTotalCents ?? quote.totalCents}
      />
    </section>
  );
}

function OptionMarks({
  recommended,
  selected,
}: {
  recommended: boolean;
  selected: boolean;
}) {
  const marks = [
    recommended ? "recomendada" : null,
    selected ? "elegida" : null,
  ].filter(Boolean);
  if (marks.length === 0) return null;
  return <span className="font-medium"> ({marks.join(", ")})</span>;
}

function BrandQuoteSection({ quote }: { quote: BrandQuoteDocument }) {
  return (
    <section className="flex break-inside-avoid flex-col gap-2">
      <SectionTitle
        title="Cotización de la marca"
        status={describeQuoteResponse(quote.response, quote.respondedOn)}
      />
      <dl className="flex flex-col">
        <AmountRow label="Reparación de la marca" cents={quote.repairCents} />
        <AmountRow label="Gestión de garantía" cents={quote.managementCents} />
      </dl>
      {quote.response === "PENDING" ? (
        <div className="flex flex-col gap-1">
          <TotalRow
            label="Si apruebas (reparación más gestión)"
            cents={quote.approveTotalCents}
          />
          <TotalRow
            label="Si rechazas (solo la gestión)"
            cents={quote.rejectTotalCents}
          />
        </div>
      ) : (
        <TotalRow
          label="Total a pagar al recoger"
          cents={
            quote.response === "APPROVED"
              ? quote.approveTotalCents
              : quote.rejectTotalCents
          }
        />
      )}
    </section>
  );
}

function SectionTitle({ title, status }: { title: string; status: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
        {title}
      </h2>
      <p className="font-medium">{status}</p>
    </div>
  );
}

function AmountRow({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-1.5">
      <dt>{label}</dt>
      <dd className="font-mono">{formatPEN(cents)}</dd>
    </div>
  );
}

function TotalRow({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4 pt-1">
      <p className="text-fg-muted">{label}</p>
      <p className="font-mono text-base font-semibold">{formatPEN(cents)}</p>
    </div>
  );
}

/** Para envolver la hoja con los botones y el enlace de regreso. */
export function QuoteSheetToolbar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
      {children}
    </div>
  );
}
