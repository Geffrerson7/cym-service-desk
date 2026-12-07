import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { NoAccess } from "@/components/panel/no-access";
import { PrintActions } from "@/components/print-actions";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClassName } from "@/components/ui/button";
import { HOME_CRUMB, ordersCrumb } from "@/lib/breadcrumbs";
import { CUSTOMER_NAME_LABELS } from "@/lib/customer-document";
import { formatLimaDateTime } from "@/lib/dates";
import {
  describeAccessories,
  describeConditions,
  ORDER_TYPE_LABELS,
} from "@/lib/order-labels";
import { qrSvg } from "@/lib/qr";
import { appOrigin } from "@/lib/request";
import { formatSchedule } from "@/lib/schedule";
import { requireUser } from "@/services/auth";
import { ORDER_NO_ACCESS } from "@/services/authorization";
import { getOrderDetail } from "@/services/orders";

export const metadata: Metadata = { title: "Imprimir orden" };

// Comprobante en una sola hoja A4, en tema claro y sin fotos (skill print-receipt).
export default function PrintOrderPage({
  params,
}: PageProps<"/ordenes/[id]/imprimir">) {
  return (
    <Suspense
      fallback={
        <div
          aria-hidden="true"
          className="mx-auto h-[60rem] max-w-3xl animate-pulse rounded-2xl bg-muted"
        />
      }
    >
      <Receipt params={params} />
    </Suspense>
  );
}

async function Receipt({
  params,
}: {
  params: PageProps<"/ordenes/[id]/imprimir">["params"];
}) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const result = await getOrderDetail(user, id);
  if (result.status === "not_found") notFound();
  // El técnico no recibe el enlace de seguimiento: no imprime comprobantes.
  if (result.status === "forbidden" || !result.order.trackingPath) {
    return <NoAccess message={ORDER_NO_ACCESS} />;
  }
  const order = result.order;
  const trackingUrl = `${appOrigin(await headers())}${order.trackingPath}`;
  const svg = await qrSvg(trackingUrl);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Breadcrumbs
        items={[
          HOME_CRUMB,
          ordersCrumb(user.role),
          { label: order.number, href: `/ordenes/${order.id}` },
          { label: "Orden en PDF" },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        {/* En el celular, el regreso lo dan las migas (← TRU-000123). */}
        <div className="hidden md:block">
          <Link
            href={`/ordenes/${order.id}`}
            className={buttonClassName("ghost")}
          >
            <span aria-hidden="true">←</span> Volver a la orden
          </Link>
        </div>
        <PrintActions documentTitle={`${order.number} · Orden de servicio`} />
      </div>

      <article className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-6 text-sm text-fg print:rounded-none print:border-0 print:p-0 print:text-xs">
        <header className="flex items-start justify-between gap-4 border-b border-line pb-3">
          <div className="flex flex-col gap-2">
            <BrandLogo />
            <div className="text-xs text-fg-muted">
              <p className="font-medium text-fg">{order.branch.name}</p>
              <p>{order.branch.address}</p>
              <p>WhatsApp {order.branch.whatsapp}</p>
              <p>{formatSchedule(order.branch.schedule)}</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 text-right">
            <p className="text-xs tracking-wide text-fg-muted uppercase">
              Orden de servicio
            </p>
            <p className="font-mono text-xl font-semibold">{order.number}</p>
            <p>{formatLimaDateTime(order.receivedAt)}</p>
            <p className="font-medium">{ORDER_TYPE_LABELS[order.type]}</p>
          </div>
        </header>

        <Block title="Cliente">
          <Row label={CUSTOMER_NAME_LABELS[order.customer.documentType]}>
            {order.customer.name}
          </Row>
          <Row label={order.customer.documentType}>
            {order.customer.documentNumber}
          </Row>
          <Row label="WhatsApp">{order.customer.whatsapp}</Row>
          <Row label="Correo">{order.customer.email ?? "—"}</Row>
        </Block>

        <Block title="Equipo">
          <Row label="Tipo">{order.equipment.typeName}</Row>
          <Row label="Marca">{order.equipment.brand ?? "—"}</Row>
          <Row label="Modelo">{order.equipment.model ?? "—"}</Row>
          <Row label="N.° de serie">{order.equipment.serialNumber ?? "—"}</Row>
        </Block>

        {order.warranty ? (
          <Block title="Garantía">
            <Row label="Comprobante">{order.warranty.purchaseReceipt}</Row>
            <Row label="Fecha de compra">{order.warranty.purchaseDate}</Row>
            <Row label="Plazo">
              {order.warranty.warrantyMonths === 1
                ? "1 mes"
                : `${order.warranty.warrantyMonths} meses`}
            </Row>
            <Row label="Vence el">{order.warranty.expiresOn}</Row>
            <Row label="Vigencia">
              {order.warranty.isValid
                ? "Vigente"
                : order.warranty.exception
                  ? "Vencida, con excepción de la marca"
                  : "Vencida"}
            </Row>
          </Block>
        ) : null}

        <Block title="Falla reportada" wide>
          <p className="whitespace-pre-line">{order.reportedFault}</p>
        </Block>

        <Block title="Accesorios y estado físico" wide>
          <Row label="Accesorios">
            {describeAccessories(order.accessories, order.accessoriesOther)}
          </Row>
          <Row label="Estado físico">
            {describeConditions(order.physicalConditions)}
          </Row>
          {order.physicalNotes ? (
            <Row label="Observaciones">{order.physicalNotes}</Row>
          ) : null}
        </Block>

        <section className="flex break-inside-avoid items-center gap-4 rounded-lg border border-line p-3">
          <div
            role="img"
            aria-label="Código QR del enlace de seguimiento"
            className="size-32 shrink-0 print:size-[3.5cm] [&>svg]:size-full"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <div className="flex flex-col gap-1">
            <p className="font-medium">Consulta el estado de tu equipo</p>
            <p className="text-fg-muted">
              Escanea el código o abre este enlace desde tu celular y escribe tu
              DNI o RUC:
            </p>
            <p className="font-mono text-xs break-all">{trackingUrl}</p>
          </div>
        </section>

        <footer className="grid break-inside-avoid grid-cols-2 gap-10 pt-10">
          <Signature label="Firma del cliente" />
          <Signature label={`Recepción · ${order.createdByName}`} />
        </footer>
      </article>
    </div>
  );
}

function Block({
  title,
  wide = false,
  children,
}: {
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-1.5 text-xs font-semibold tracking-wide text-fg-muted uppercase">
        {title}
      </h2>
      <div
        className={
          wide ? "flex flex-col gap-1" : "grid grid-cols-2 gap-x-6 gap-y-1"
        }
      >
        {children}
      </div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p>
      <span className="text-fg-muted">{label}: </span>
      {children}
    </p>
  );
}

function Signature({ label }: { label: string }) {
  return (
    <div className="border-t border-fg pt-1 text-center text-xs text-fg-muted">
      {label}
    </div>
  );
}
