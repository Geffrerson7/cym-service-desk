import Link from "next/link";

import { PencilIcon } from "@/components/icons/action-icons";
import { ConfirmActionButton } from "@/components/panel/confirm-action-button";
import { NoAccess } from "@/components/panel/no-access";
import { buttonClassName } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, Td, Th, THead } from "@/components/ui/table";
import { formatLimaDateTime } from "@/lib/dates";
import type { SessionUser } from "@/services/auth";
import {
  DRAFT_TTL_DAYS,
  listOrderDrafts,
  type OrderDraftListItem,
} from "@/services/order-drafts";

import { deleteOrderDraftAction } from "./actions";

/** Enlace para continuar un borrador: abre el formulario con sus datos. */
function continueHref(id: string): string {
  return `/ordenes?pestana=borradores&borrador=${encodeURIComponent(id)}`;
}

function kindLabel(draft: OrderDraftListItem): string {
  return draft.kind === "REENTRY"
    ? `Reingreso de ${draft.originalNumber ?? "una orden"}`
    : "Orden nueva";
}

/**
 * Pestaña "Borradores" de Órdenes (decisión del cliente posterior a docs/):
 * formularios de orden nueva y de reingreso guardados a medias, sin fotos.
 * Vencen a los 7 días sin cambios. DEMO los ve, sin continuar ni eliminar.
 */
export async function DraftsSection({
  user,
  page,
}: {
  user: SessionUser;
  page: number;
}) {
  const result = await listOrderDrafts(user, page);
  if (!result) return <NoAccess />;
  const readOnly = user.role === "DEMO";
  const showBranch = user.role !== "ADMIN_SUCURSAL";

  if (result.items.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-card p-6 text-center">
        <p className="font-medium text-fg">No hay borradores.</p>
        <p className="mt-1 text-sm text-fg-muted">
          En “Nueva orden” o “Registrar reingreso”, usa “Guardar borrador” para
          continuar después. Se borran solos a los {DRAFT_TTL_DAYS} días sin
          cambios.
        </p>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">
        Los borradores no tienen número de orden ni fotos, y se borran solos a
        los {DRAFT_TTL_DAYS} días sin cambios.
      </p>

      {/* Escritorio y tablet */}
      <div className="hidden md:block">
        <Table>
          <THead>
            <tr>
              <Th>Tipo</Th>
              <Th>Cliente</Th>
              <Th>Equipo</Th>
              {showBranch ? <Th>Sucursal</Th> : null}
              <Th>Último cambio</Th>
              <Th>Vence</Th>
              <Th>
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </THead>
          <TBody>
            {result.items.map((draft) => (
              <tr key={draft.id} className="hover:bg-muted">
                <Td className="font-medium">{kindLabel(draft)}</Td>
                <Td>
                  <CustomerCell draft={draft} />
                </Td>
                <Td>{draft.equipment ?? <Missing />}</Td>
                {showBranch ? <Td>{draft.branchName ?? <Missing />}</Td> : null}
                <Td>
                  <span className="block">
                    {formatLimaDateTime(draft.updatedAt)}
                  </span>
                  <span className="block text-xs text-fg-muted">
                    {draft.updatedByName}
                  </span>
                </Td>
                <Td className="font-mono">{draft.expiresOn}</Td>
                <Td>
                  <DraftActions draft={draft} readOnly={readOnly} iconOnly />
                </Td>
              </tr>
            ))}
          </TBody>
        </Table>
      </div>

      {/* Celular */}
      <ul className="flex flex-col gap-3 md:hidden">
        {result.items.map((draft) => (
          <li
            key={draft.id}
            className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4"
          >
            <p className="font-medium text-fg">{kindLabel(draft)}</p>
            <CustomerCell draft={draft} />
            <p className="text-sm text-fg">{draft.equipment ?? <Missing />}</p>
            <p className="text-sm text-fg-muted">
              {showBranch && draft.branchName ? `${draft.branchName} · ` : ""}
              {formatLimaDateTime(draft.updatedAt)} · {draft.updatedByName}
            </p>
            <p className="text-sm text-fg-muted">
              Vence el <span className="font-mono">{draft.expiresOn}</span>
            </p>
            <DraftActions draft={draft} readOnly={readOnly} />
          </li>
        ))}
      </ul>

      <Pagination
        pagination={result.pagination}
        basePath="/ordenes"
        params={{ pestana: "borradores" }}
        itemsLabel="borradores"
      />
    </div>
  );
}

function CustomerCell({ draft }: { draft: OrderDraftListItem }) {
  if (!draft.customerName && !draft.documentNumber) return <Missing />;
  return (
    <span className="flex flex-col">
      <span className="text-fg">{draft.customerName ?? "Sin nombre"}</span>
      {draft.documentNumber ? (
        <span className="font-mono text-xs text-fg-muted">
          {draft.documentNumber}
        </span>
      ) : null}
    </span>
  );
}

/** Dato que el borrador aún no tiene. */
function Missing() {
  return <span className="text-fg-muted">Sin completar</span>;
}

function DraftActions({
  draft,
  readOnly,
  iconOnly = false,
}: {
  draft: OrderDraftListItem;
  readOnly: boolean;
  iconOnly?: boolean;
}) {
  const remove = (
    <ConfirmActionButton
      action={deleteOrderDraftAction.bind(null, draft.id)}
      triggerLabel="Eliminar"
      triggerSrLabel={`el borrador: ${kindLabel(draft)}`}
      icon={iconOnly ? "remove" : undefined}
      title="Eliminar borrador"
      description="El borrador se borrará y no se podrá recuperar. No afecta a ninguna orden."
      confirmLabel="Eliminar"
      confirmVariant="danger"
      successMessage="Borrador eliminado."
      disabled={readOnly}
    />
  );

  if (iconOnly) {
    return (
      <div className="flex justify-end gap-1">
        {readOnly ? (
          <IconButton icon="edit" label="Continuar" disabled />
        ) : (
          <Link
            href={continueHref(draft.id)}
            aria-label={`Continuar el borrador: ${kindLabel(draft)}`}
            className="group relative inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
          >
            <PencilIcon className="size-5" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-md bg-fg px-2 py-1 text-xs font-medium whitespace-nowrap text-surface opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
            >
              Continuar
            </span>
          </Link>
        )}
        {remove}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {readOnly ? (
        <button type="button" disabled className={buttonClassName("primary")}>
          Continuar
        </button>
      ) : (
        <Link
          href={continueHref(draft.id)}
          className={buttonClassName("primary")}
        >
          Continuar
        </Link>
      )}
      {remove}
    </div>
  );
}
