import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { OrderPriorityTag } from "@/components/order-priority-tag";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { NoAccess } from "@/components/panel/no-access";
import { Alert } from "@/components/ui/alert";
import { ChatIcon } from "@/components/icons/action-icons";
import { Button, buttonClassName } from "@/components/ui/button";
import { CUSTOMER_NAME_LABELS } from "@/lib/customer-document";
import { formatLimaDateTime, toLimaPlainDate } from "@/lib/dates";
import {
  describeAccessories,
  describeConditions,
  ORDER_TYPE_LABELS,
  QUOTE_RESPONSE_LABELS,
  STA_SHIPMENT_LABELS,
} from "@/lib/order-labels";
import { centsToDecimalString, formatPEN } from "@/lib/money";
import { qrSvg } from "@/lib/qr";
import { appOrigin } from "@/lib/request";
import {
  describeEquipmentForMessage,
  quoteReadyMessage,
  whatsappUrl,
} from "@/lib/whatsapp";
import { formatSchedule } from "@/lib/schedule";
import { requireUser } from "@/services/auth";
import { ORDER_NO_ACCESS } from "@/services/authorization";
import {
  getOrderDetail,
  getOrderEditOptions,
  listAssignableTechnicians,
  type LinkedOrder,
  listTransferDestinations,
  type OrderDetail,
} from "@/services/orders";
import { getOrderQuote } from "@/services/quotes";
import {
  getOrderCharges,
  getOrderSettlement,
  type OrderCharges,
  type OrderSettlementView,
} from "@/services/work-settlement";

import { backToListHref } from "../list-query";
import { AssignTechnicianButton } from "./assign-technician-button";
import { ClassifyWarrantyButton } from "./classify-warranty-button";
import { CopyLinkButton } from "./copy-link-button";
import { DiscardWorkButtons } from "./discard-work-button";
import { DeliverOrderButton } from "./deliver-order-button";
import { EditOrderButton } from "./edit-order-button";
import { NoteForm } from "./note-form";
import { OrderHistory } from "./order-history";
import { PhotoGallery } from "./photo-gallery";
import { QuotePanel } from "./quote-panel";
import { RevertStatusButton } from "./revert-status-button";
import { StaReturnButton } from "./sta-return-button";
import { StaShipmentButton } from "./sta-shipment-button";
import { WarrantyPurchaseButton } from "./warranty-purchase-button";
import { TransferOrderButton } from "./transfer-order-button";

export const metadata: Metadata = { title: "Detalle de la orden" };

export default function OrderDetailPage({
  params,
  searchParams,
}: PageProps<"/ordenes/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Detail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Detail({
  params,
  searchParams,
}: {
  params: PageProps<"/ordenes/[id]">["params"];
  searchParams: PageProps<"/ordenes/[id]">["searchParams"];
}) {
  const [{ id }, query, user] = await Promise.all([
    params,
    searchParams,
    requireUser(),
  ]);
  const backHref = backToListHref(query.volver);
  const result = await getOrderDetail(user, id);
  if (result.status === "not_found") notFound();
  if (result.status === "forbidden") {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href={backHref} />
        <NoAccess message={ORDER_NO_ACCESS} />
      </div>
    );
  }

  const order = result.order;
  const [
    technicians,
    equipmentTypes,
    transferDestinations,
    quote,
    settlement,
    charges,
  ] = await Promise.all([
    order.permissions.showAssign
      ? listAssignableTechnicians(user, order.id).then((list) => list ?? [])
      : [],
    order.permissions.showEdit
      ? getOrderEditOptions(user, order.id).then((list) => list ?? [])
      : [],
    order.permissions.showTransfer
      ? listTransferDestinations(user, order.branch.id).then(
          (list) => list ?? [],
        )
      : [],
    getOrderQuote(user, order.id),
    getOrderSettlement(user, order.id),
    getOrderCharges(user, order.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={backHref} />

      <header className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold text-fg">
              {order.number}
            </h1>
            <OrderStatusBadge status={order.status} />
            {order.isPriority ? <OrderPriorityTag /> : null}
          </div>
          <p className="text-sm text-fg-muted">
            {ORDER_TYPE_LABELS[order.type]} · Ingresó el{" "}
            {formatLimaDateTime(order.receivedAt)} · Sucursal{" "}
            {order.branch.name}
          </p>
          <p className="text-sm text-fg-muted">
            Registrada por {order.createdByName}
          </p>
          {order.reentryOf ? (
            <p className="text-sm text-fg">
              Reingreso por garantía de servicio de{" "}
              <OrderLink order={order.reentryOf} />
            </p>
          ) : null}
          {order.reentries.length > 0 ? (
            <p className="text-sm text-fg">
              {order.reentries.length === 1 ? "Reingreso:" : "Reingresos:"}{" "}
              {order.reentries.map((reentry, index) => (
                <span key={reentry.id}>
                  {index > 0 ? ", " : null}
                  <OrderLink order={reentry} />
                </span>
              ))}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {order.permissions.showTransfer ? (
            <TransferOrderButton
              orderId={order.id}
              orderNumber={order.number}
              currentBranchName={order.branch.name}
              technicianName={order.technician?.name ?? null}
              destinations={transferDestinations}
              disabled={!order.permissions.canTransfer}
            />
          ) : null}
          {order.revert ? (
            <RevertStatusButton
              orderId={order.id}
              orderNumber={order.number}
              current={order.status}
              target={order.revert.to}
              effect={order.revert.effect}
              disabled={!order.permissions.canRevert}
            />
          ) : null}
          {order.trackingPath ? (
            <Link
              href={`/ordenes/${order.id}/imprimir`}
              className={buttonClassName("secondary")}
            >
              Imprimir o PDF
            </Link>
          ) : null}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-6">
          <Panel title="Cliente">
            <Fields>
              <Field label={CUSTOMER_NAME_LABELS[order.customer.documentType]}>
                {order.customer.name}
              </Field>
              {order.customer.documentNumber ? (
                <Field label={order.customer.documentType} mono>
                  {order.customer.documentNumber}
                </Field>
              ) : null}
              {order.customer.whatsapp ? (
                <Field label="WhatsApp" mono>
                  {order.customer.whatsapp}
                </Field>
              ) : null}
              {order.customer.documentNumber ? (
                <Field label="Correo">
                  {order.customer.email ?? "Sin correo"}
                </Field>
              ) : null}
            </Fields>
          </Panel>

          <Panel title="Equipo y falla">
            <Fields>
              <Field label="Tipo de equipo">{order.equipment.typeName}</Field>
              <Field label="Marca">{order.equipment.brand ?? "—"}</Field>
              <Field label="Modelo">{order.equipment.model ?? "—"}</Field>
              <Field label="N.° de serie" mono>
                {order.equipment.serialNumber ?? "—"}
              </Field>
            </Fields>
            <dl>
              <Field label="Falla reportada">
                <span className="whitespace-pre-line">
                  {order.reportedFault}
                </span>
              </Field>
            </dl>
            {order.permissions.showEdit ? (
              <EditOrderButton
                orderId={order.id}
                orderNumber={order.number}
                initial={{
                  equipmentTypeId: order.equipmentTypeId,
                  brand: order.equipment.brand ?? "",
                  model: order.equipment.model ?? "",
                  serialNumber: order.equipment.serialNumber ?? "",
                  reportedFault: order.reportedFault,
                }}
                equipmentTypes={equipmentTypes}
                disabled={!order.permissions.canEdit}
              />
            ) : null}
          </Panel>

          {quote ? (
            <QuotePanel
              orderId={order.id}
              orderNumber={order.number}
              data={quote}
              whatsappHref={
                quote.showEditor && quote.quote?.response === "PENDING"
                  ? await quoteWhatsappHref(order)
                  : null
              }
            />
          ) : null}

          {settlement ? (
            <SettlementPanel
              orderId={order.id}
              orderNumber={order.number}
              settlement={settlement}
            />
          ) : null}

          {charges ? <ChargesPanel charges={charges} /> : null}

          <Panel title="Accesorios y estado físico">
            <dl className="flex flex-col gap-4">
              <Field label="Accesorios">
                {describeAccessories(order.accessories, order.accessoriesOther)}
              </Field>
              <Field label="Estado físico">
                {describeConditions(order.physicalConditions)}
              </Field>
              {order.physicalNotes ? (
                <Field label="Observaciones">
                  <span className="whitespace-pre-line">
                    {order.physicalNotes}
                  </span>
                </Field>
              ) : null}
            </dl>
            <PhotosBlock order={order} />
          </Panel>

          <Panel title="Historial">
            {order.permissions.canAddNote ? (
              <div className="border-b border-line pb-4">
                <NoteForm orderId={order.id} />
              </div>
            ) : null}
            <OrderHistory events={order.events} />
          </Panel>
        </div>

        <div className="flex flex-col gap-6">
          <Panel title="Técnico">
            <p
              className={
                order.technician ? "font-medium text-fg" : "text-fg-muted"
              }
            >
              {order.technician?.name ?? "Sin asignar"}
            </p>
            {order.permissions.showAssign ? (
              <AssignTechnicianButton
                orderId={order.id}
                orderNumber={order.number}
                current={order.technician}
                technicians={technicians}
                willStartDiagnosis={order.status === "INGRESADO"}
                disabled={!order.permissions.canAssign}
              />
            ) : null}
          </Panel>

          {order.warranty ? (
            <Panel title="Garantía">
              <p className="font-medium text-fg">
                {order.warranty.isValid
                  ? "Garantía vigente"
                  : order.warranty.exception
                    ? "Garantía vencida · Excepción aprobada por la marca"
                    : "Garantía vencida"}
              </p>
              <dl className="flex flex-col gap-3">
                <Field label="Comprobante" mono>
                  {order.warranty.purchaseReceipt}
                </Field>
                <Field label="Fecha de compra">
                  {order.warranty.purchaseDate}
                </Field>
                <Field label="Plazo">
                  {order.warranty.warrantyMonths === 1
                    ? "1 mes"
                    : `${order.warranty.warrantyMonths} meses`}
                </Field>
                <Field label="Vence el">{order.warranty.expiresOn}</Field>
              </dl>
              <WarrantyCause order={order} />
            </Panel>
          ) : order.permissions.showWarrantyPurchase ? (
            <Panel title="Garantía">
              <p className="text-sm text-fg-muted">
                Faltan los datos de compra para saber si la garantía está
                vigente.
              </p>
              <WarrantyPurchaseButton
                orderId={order.id}
                orderNumber={order.number}
                intakeDate={toLimaPlainDate(order.receivedAt)}
                disabled={!order.permissions.canWarrantyPurchase}
              />
            </Panel>
          ) : null}

          {order.staShipment ? (
            <StaShipmentPanel
              order={order}
              shipment={order.staShipment}
              whatsappHref={
                order.permissions.showStaQuoteNotice
                  ? await quoteWhatsappHref(order, true)
                  : null
              }
            />
          ) : null}

          {order.deliveredAt ? (
            <Panel title="Entrega">
              <p className="text-fg">
                Entregado el{" "}
                <time dateTime={order.deliveredAt.toISOString()}>
                  {formatLimaDateTime(order.deliveredAt)}
                </time>
              </p>
              {order.payment ? (
                <dl className="flex flex-col gap-3 border-t border-line pt-4">
                  <Field label="Monto cobrado" mono>
                    {formatPEN(order.payment.amountCents)}
                  </Field>
                  <Field label="Método de pago">
                    {order.payment.method ?? "Sin cobro"}
                  </Field>
                  <Field label="Fecha del cobro">
                    <time dateTime={order.payment.paidAt.toISOString()}>
                      {formatLimaDateTime(order.payment.paidAt)}
                    </time>
                  </Field>
                  <Field label="Sucursal donde se cobró">
                    {order.payment.branchName}
                  </Field>
                  <Field label="Registrado por">
                    {order.payment.takenByName}
                  </Field>
                </dl>
              ) : null}
            </Panel>
          ) : order.permissions.showDeliver ? (
            <Panel title="Entrega">
              <p className="text-sm text-fg-muted">
                El equipo está listo. Registra la entrega cuando el cliente lo
                recoja.
              </p>
              <DeliverOrderButton
                orderId={order.id}
                orderNumber={order.number}
                status={order.status}
                accessories={describeAccessories(
                  order.accessories,
                  order.accessoriesOther,
                )}
                hasAccessories={order.accessories.length > 0}
                totalCents={
                  charges?.status === "ready" ? charges.totalCents : null
                }
                disabled={!order.permissions.canDeliver}
              />
            </Panel>
          ) : null}

          {order.trackingPath ? (
            <TrackingPanel trackingPath={order.trackingPath} />
          ) : null}

          <Panel title="Sucursal">
            <p className="font-medium text-fg">{order.branch.name}</p>
            <p className="text-sm text-fg-muted">{order.branch.address}</p>
            <p className="font-mono text-sm text-fg-muted">
              WhatsApp {order.branch.whatsapp}
            </p>
            <p className="text-sm text-fg-muted">
              {formatSchedule(order.branch.schedule)}
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

/**
 * Aviso de cotización lista por WhatsApp (sin montos ni documento): la de la
 * tienda (HU-26) o la de la marca (HU-28, `fromBrand`).
 */
async function quoteWhatsappHref(
  order: OrderDetail,
  fromBrand = false,
): Promise<string | null> {
  if (!order.customer.whatsapp || !order.trackingPath) return null;
  const trackingUrl = `${appOrigin(await headers())}${order.trackingPath}`;
  return whatsappUrl(
    order.customer.whatsapp,
    quoteReadyMessage({
      customerName: order.customer.name,
      documentType: order.customer.documentType,
      orderNumber: order.number,
      equipment: describeEquipmentForMessage(order.equipment),
      branchName: order.branch.name,
      trackingUrl,
      fromBrand,
    }),
  );
}

async function TrackingPanel({ trackingPath }: { trackingPath: string }) {
  const url = `${appOrigin(await headers())}${trackingPath}`;
  const svg = await qrSvg(url);
  return (
    <Panel title="Seguimiento del cliente">
      <div
        role="img"
        aria-label="Código QR del enlace de seguimiento"
        className="size-40 self-center overflow-hidden rounded-lg [&>svg]:size-full"
        // SVG generado en el servidor a partir de nuestro propio enlace.
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-sm break-all text-fg-muted">{url}</p>
      <p className="text-sm text-fg-muted">
        Para ver el estado, el cliente escribe el DNI o RUC del titular.
      </p>
      <CopyLinkButton url={url} />
    </Panel>
  );
}

function PhotosBlock({ order }: { order: OrderDetail }) {
  if (order.photos.length > 0) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-fg-muted">Fotos al ingresar</p>
        <PhotoGallery photos={order.photos} />
      </div>
    );
  }
  if (order.hiddenPhotoCount > 0) {
    return (
      <Alert variant="info">
        Esta orden tiene {order.hiddenPhotoCount} foto(s), pero no se pueden
        mostrar en este momento.
      </Alert>
    );
  }
  return <p className="text-sm text-fg-muted">Sin fotos.</p>;
}

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 w-fit items-center gap-1 rounded-lg text-sm font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
    >
      <span aria-hidden="true">←</span> Volver al listado
    </Link>
  );
}

/**
 * Envío al servicio técnico autorizado de la marca (HU-18), su respuesta
 * (HU-19) y la cotización externa con la respuesta del cliente (HU-28).
 */
function StaShipmentPanel({
  order,
  shipment,
  whatsappHref,
}: {
  order: OrderDetail;
  shipment: NonNullable<OrderDetail["staShipment"]>;
  /** Aviso de la cotización de la marca pendiente; null si no aplica. */
  whatsappHref: string | null;
}) {
  const registered =
    shipment.staName && shipment.sentAt
      ? { staName: shipment.staName, sentAt: shipment.sentAt }
      : null;
  return (
    <Panel title="Envío a la marca">
      {shipment.state ? (
        <p className="font-medium text-fg">
          {STA_SHIPMENT_LABELS[shipment.state]}
        </p>
      ) : null}
      {registered ? (
        <dl className="flex flex-col gap-3">
          <Field label="Servicio técnico autorizado">
            {registered.staName}
          </Field>
          <Field label="Fecha de envío">{shipment.sentOn}</Field>
        </dl>
      ) : (
        <p className="text-sm text-fg-muted">
          Registra el servicio técnico autorizado y la fecha cuando el equipo
          salga a la marca.
        </p>
      )}
      {shipment.resolution ? (
        <dl className="flex flex-col gap-3 border-t border-line pt-4">
          <Field label="Respuesta de la marca">{shipment.resolution}</Field>
          {shipment.returnedOn ? (
            <Field label="Fecha de retorno">{shipment.returnedOn}</Field>
          ) : null}
          {shipment.quote ? (
            <>
              <Field label="Reparación de la marca" mono>
                {formatPEN(shipment.quote.amountCents)}
              </Field>
              <Field label="Respuesta del cliente">
                {QUOTE_RESPONSE_LABELS[shipment.quote.response]}
                {shipment.quote.respondedAt ? (
                  <span className="text-fg-muted">
                    {" "}
                    ·{" "}
                    <time dateTime={shipment.quote.respondedAt.toISOString()}>
                      {formatLimaDateTime(shipment.quote.respondedAt)}
                    </time>
                  </span>
                ) : null}
              </Field>
            </>
          ) : null}
          {shipment.creditNote ? (
            <>
              <Field label="Se aplica como">{shipment.creditNote.type}</Field>
              {shipment.creditNote.product ? (
                <Field label="Producto equivalente">
                  {shipment.creditNote.product}
                </Field>
              ) : null}
              {shipment.creditNote.amountCents !== null ? (
                <Field label="Saldo a favor" mono>
                  {formatPEN(shipment.creditNote.amountCents)}
                </Field>
              ) : null}
            </>
          ) : null}
          {shipment.managementFeeCents !== null ? (
            <Field label="Gestión de garantía" mono>
              {formatPEN(shipment.managementFeeCents)}
            </Field>
          ) : null}
        </dl>
      ) : null}
      {order.permissions.showStaQuoteNotice && whatsappHref ? (
        order.permissions.canStaQuoteNotice ? (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClassName("secondary", "self-start")}
          >
            <ChatIcon className="size-4" />
            Enviar por WhatsApp
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
        ) : (
          <Button variant="secondary" disabled className="self-start">
            <ChatIcon className="size-4" />
            Enviar por WhatsApp
          </Button>
        )
      ) : null}
      {order.permissions.showStaShipment || order.permissions.showStaReturn ? (
        <div className="flex flex-wrap gap-3">
          {order.permissions.showStaReturn && registered ? (
            <StaReturnButton
              orderId={order.id}
              orderNumber={order.number}
              sentAt={registered.sentAt}
              suggestedManagementFee={centsToDecimalString(
                order.staShipment?.suggestedManagementFeeCents ?? 0,
              )}
              disabled={!order.permissions.canStaReturn}
            />
          ) : null}
          {order.permissions.showStaShipment ? (
            <StaShipmentButton
              orderId={order.id}
              orderNumber={order.number}
              intakeDate={toLimaPlainDate(order.receivedAt)}
              current={registered}
              disabled={!order.permissions.canStaShipment}
            />
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}

/** Causa de la falla en garantía (HU-17): la clasificación o el botón para hacerla. */
function WarrantyCause({ order }: { order: OrderDetail }) {
  if (order.warrantyCause) {
    return (
      <dl className="flex flex-col gap-3 border-t border-line pt-4">
        <Field label="Causa de la falla">{order.warrantyCause.label}</Field>
        {order.warrantyCause.reason ? (
          <div className="flex flex-col gap-0.5">
            <dt className="text-sm text-fg-muted">
              Motivo de la clasificación
            </dt>
            <dd className="break-words whitespace-pre-line text-fg">
              {order.warrantyCause.reason}
            </dd>
          </div>
        ) : null}
      </dl>
    );
  }
  if (order.classifyMoves.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="text-sm text-fg-muted">
        Revisa el equipo y clasifica la causa de la falla para decidir si va a
        la marca o pasa a servicio técnico.
      </p>
      <ClassifyWarrantyButton
        order={{ id: order.id, number: order.number, status: order.status }}
        moves={order.classifyMoves}
      />
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
      <h2 className="text-base font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Liquidación del trabajo (HU-31, criterio 5): lo ejecutado o el trabajo de
 * descarte, con quién y cuándo lo registró. Lo que se cobra es la HU-32.
 */
function SettlementPanel({
  orderId,
  orderNumber,
  settlement,
}: {
  orderId: string;
  orderNumber: string;
  settlement: OrderSettlementView;
}) {
  return (
    <Panel title="Trabajo ejecutado">
      {settlement.lines.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line">
          {settlement.lines.map((line, index) => (
            <li
              key={index}
              className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-fg">
                  <span className="text-fg-muted">{line.typeLabel}:</span>{" "}
                  {line.description}
                </p>
                <p className="shrink-0 font-mono text-fg">
                  {formatPEN(line.priceCents)}
                </p>
              </div>
              <p className="text-sm text-fg-muted">
                Registrado por {line.createdByName} ·{" "}
                <time dateTime={line.createdAt.toISOString()}>
                  {formatLimaDateTime(line.createdAt)}
                </time>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">
          Si el técnico hizo un trabajo para descartar la falla, regístralo: se
          cobra solo ese trabajo en lugar del diagnóstico.
        </p>
      )}
      {settlement.showDiscard ? (
        <DiscardWorkButtons
          orderId={orderId}
          orderNumber={orderNumber}
          current={settlement.discard}
          disabled={!settlement.canEditDiscard}
        />
      ) : null}
    </Panel>
  );
}

/**
 * Liquidación de la orden (HU-32): lo que se cobra al entregar según cómo
 * terminó, concepto por concepto y el total (criterio 5).
 */
function ChargesPanel({ charges }: { charges: OrderCharges }) {
  if (charges.status === "missing") {
    return (
      <Panel title="Liquidación">
        <p className="text-sm text-fg-muted">
          No se puede calcular el cobro: la orden se terminó sin registrar lo
          ejecutado.
        </p>
      </Panel>
    );
  }
  return (
    <Panel title="Liquidación">
      <p className="text-sm text-fg-muted">{charges.caseLabel}</p>
      <dl className="flex flex-col divide-y divide-line">
        {charges.lines.map((line, index) => (
          <div
            key={index}
            className="flex items-baseline justify-between gap-4 py-3 first:pt-0"
          >
            <dt className="text-fg">{line.concept}</dt>
            <dd className="shrink-0 font-mono text-fg">
              {formatPEN(line.amountCents)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
        <p className="font-medium text-fg">Total a cobrar</p>
        <p className="font-mono text-xl font-semibold text-fg">
          {formatPEN(charges.totalCents)}
        </p>
      </div>
    </Panel>
  );
}

/** Número de otra orden: enlace si el usuario puede abrirla; si no, texto. */
function OrderLink({ order }: { order: LinkedOrder }) {
  return order.canOpen ? (
    <Link
      href={`/ordenes/${order.id}`}
      className="rounded font-mono font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
    >
      {order.number}
    </Link>
  ) : (
    <span className="font-mono font-medium">{order.number}</span>
  );
}

function Fields({ children }: { children: ReactNode }) {
  return <dl className="grid gap-4 sm:grid-cols-2">{children}</dl>;
}

function Field({
  label,
  mono = false,
  children,
}: {
  label: string;
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className={mono ? "font-mono text-fg" : "text-fg"}>{children}</dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-11 w-40 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded-2xl bg-muted" />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="h-96 animate-pulse rounded-2xl bg-muted" />
        <div className="h-72 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  );
}
