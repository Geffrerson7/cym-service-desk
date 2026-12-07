"use client";

import { useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useActionState,
  useRef,
  useState,
  useTransition,
} from "react";

import {
  RestoreIcon,
  SearchIcon,
  XIcon,
} from "@/components/icons/action-icons";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import {
  orderReentrySchema,
  orderReentryWithBranchSchema,
} from "@/lib/schemas/order";
import type { ReentryDraftValues } from "@/lib/schemas/order-draft";
import type { OrderFormOptions, ReentryCandidate } from "@/services/orders";

import {
  createReentryOrderAction,
  saveOrderDraftAction,
  searchReentryAction,
} from "./actions";
import { DRAFTS_TAB_HREF } from "./list-query";
import { DraftFooter, IntakeConditionSection, Section } from "./order-form";
import type { PickedPhoto } from "./photo-picker";

type Created = { id: string; number: string; withinWarranty: boolean };
/** Orden entregada que admite el reingreso (con su cliente y equipo). */
export type Selectable = ReentryCandidate & {
  source: NonNullable<ReentryCandidate["source"]>;
};

/** Borrador de reingreso que se está continuando (sin fotos). */
export type ReentryDraft = {
  id: string;
  values: ReentryDraftValues;
  original: Selectable;
};

/**
 * "Registrar reingreso" (HU-30): busca la orden entregada por número o por
 * DNI o RUC, en cualquier sucursal, y registra la nueva orden con el cliente y
 * el equipo de la original. Dentro del plazo de garantía de servicio queda
 * como reingreso con prioridad; fuera de él, como una orden normal.
 */
export function ReentryButton({
  options,
  draft,
  disabled = false,
}: {
  options: OrderFormOptions;
  /** Con un borrador, se abre solo, en el formulario y con sus datos. */
  draft?: ReentryDraft;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(draft));
  const [selected, setSelected] = useState<Selectable | null>(
    draft?.original ?? null,
  );
  const toast = useToast();
  const router = useRouter();
  const close = () => {
    setOpen(false);
    setSelected(null);
    // Quita ?borrador= de la URL para que no se vuelva a abrir.
    if (draft) router.replace(DRAFTS_TAB_HREF);
  };

  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <RestoreIcon className="size-4" />
        Registrar reingreso
      </Button>
      <Dialog
        open={open}
        onClose={close}
        size="lg"
        title={
          selected ? `Reingreso de ${selected.number}` : "Registrar reingreso"
        }
        description={
          selected
            ? "Registra lo que deja el cliente. El cliente y el equipo son los de la orden original."
            : "Busca la orden entregada por su número o por el DNI o RUC del cliente, en cualquier sucursal."
        }
      >
        {selected ? (
          <ReentryForm
            key={selected.id}
            options={options}
            original={selected}
            // El borrador solo aplica a su propia orden original.
            draft={
              draft && draft.original.id === selected.id ? draft : undefined
            }
            onBack={() => setSelected(null)}
            onCancel={close}
            onDraftSaved={(withPhotos) => {
              setOpen(false);
              setSelected(null);
              toast.success(
                withPhotos
                  ? "Borrador guardado, sin las fotos. Está en la pestaña Borradores."
                  : "Borrador guardado. Está en la pestaña Borradores.",
              );
              router.push(DRAFTS_TAB_HREF);
            }}
            onSuccess={(order) => {
              setOpen(false);
              setSelected(null);
              toast.success(
                order.withinWarranty
                  ? `Reingreso ${order.number} registrado con prioridad.`
                  : `Orden ${order.number} registrada.`,
              );
              router.push(`/ordenes/${order.id}`);
            }}
          />
        ) : (
          <ReentrySearch onSelect={setSelected} onCancel={close} />
        )}
      </Dialog>
    </>
  );
}

function ReentrySearch({
  onSelect,
  onCancel,
}: {
  onSelect: (candidate: Selectable) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ActionResult<ReentryCandidate[]> | null>(
    null,
  );
  const [isSearching, startSearch] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  /** Vuelve al buscador vacío, sin resultados, listo para escribir otra vez. */
  function clear() {
    setQuery("");
    setResult(null);
    inputRef.current?.focus();
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startSearch(async () => {
      setResult(await searchReentryAction(query));
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={search}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        noValidate
      >
        <div className="flex-1">
          <Input
            ref={inputRef}
            id="reentry-query"
            name="query"
            label="Número de orden, DNI o RUC"
            autoComplete="off"
            placeholder="TRU-000123"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            disabled={isSearching}
          />
        </div>
        <Button
          type="submit"
          disabled={query.trim() === ""}
          pending={isSearching}
        >
          {isSearching ? null : <SearchIcon className="size-4" />}
          {isSearching ? "Buscando…" : "Buscar"}
        </Button>
        <Button
          variant="secondary"
          onClick={clear}
          disabled={isSearching || (query === "" && result === null)}
        >
          <XIcon className="size-4" />
          Limpiar
        </Button>
      </form>

      {result && !result.ok ? (
        <Alert variant="error">{result.error}</Alert>
      ) : null}

      {result?.ok ? (
        <ul className="flex flex-col gap-3" aria-label="Órdenes entregadas">
          {result.data.map((candidate) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}

      <div className="flex justify-end">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function CandidateCard({
  candidate,
  onSelect,
}: {
  candidate: ReentryCandidate;
  onSelect: (candidate: Selectable) => void;
}) {
  const { eligibility, source } = candidate;
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-mono font-semibold text-fg">{candidate.number}</p>
        <p className="text-sm text-fg-muted">
          Sucursal {candidate.branchName} · Entregada el {candidate.deliveredOn}
        </p>
      </div>
      <p className="text-sm text-fg">
        {candidate.equipment}
        <span className="text-fg-muted"> · {candidate.customerName}</span>
      </p>
      <p className="text-sm text-fg-muted">
        {eligibility.kind === "WITHIN"
          ? `Dentro del plazo de garantía de servicio (cubre hasta el ${eligibility.expiresOn}).`
          : eligibility.kind === "EXPIRED"
            ? `Fuera del plazo de garantía de servicio (venció el ${eligibility.expiredOn}). Se registra como una orden normal.`
            : eligibility.kind === "NOT_REPAIRED"
              ? "No tuvo una reparación en tienda: no tiene garantía de servicio."
              : `Ya tiene un reingreso en curso: ${eligibility.reentryNumber}.`}
      </p>
      {source ? (
        <Button
          variant={eligibility.kind === "WITHIN" ? "primary" : "secondary"}
          className="self-start"
          onClick={() => onSelect({ ...candidate, source })}
        >
          {eligibility.kind === "WITHIN"
            ? "Registrar reingreso"
            : "Registrar como orden normal"}
        </Button>
      ) : null}
    </li>
  );
}

const EMPTY = {
  branchId: "",
  reportedFault: "",
  accessories: [] as string[],
  accessoriesOther: "",
  physicalConditions: [] as string[],
  physicalNotes: "",
};
type Values = typeof EMPTY;
type TextField =
  "branchId" | "reportedFault" | "accessoriesOther" | "physicalNotes";

function ReentryForm({
  options,
  original,
  draft,
  onBack,
  onCancel,
  onSuccess,
  onDraftSaved,
}: {
  options: OrderFormOptions;
  original: Selectable;
  draft?: ReentryDraft;
  onBack: () => void;
  onCancel: () => void;
  onSuccess: (order: Created) => void;
  onDraftSaved: (withPhotos: boolean) => void;
}) {
  const within = original.eligibility.kind === "WITHIN";
  const [values, setValues] = useState<Values>(
    draft
      ? { ...EMPTY, ...draft.values }
      : {
          ...EMPTY,
          // Es la misma falla: se precarga y se puede precisar.
          reportedFault: original.source.reportedFault,
        },
  );
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [isSavingDraft, startSaveDraft] = useTransition();
  const [draftError, setDraftError] = useState<string | null>(null);

  function saveDraft() {
    setDraftError(null);
    startSaveDraft(async () => {
      const result = await saveOrderDraftAction({
        kind: "REENTRY",
        draftId: draft?.id,
        originalOrderId: original.id,
        values,
      });
      if (result.ok) onDraftSaved(photos.length > 0);
      else setDraftError(result.error);
    });
  }

  const [state, formAction, isPending] = useActionState<
    ActionResult<Created> | null,
    FormData
  >(async (previous, formData) => {
    formData.delete("photos");
    for (const photo of photos) formData.append("photos", photo.file);
    const result = await createReentryOrderAction(
      original.id,
      previous,
      formData,
    );
    if (result.ok) onSuccess(result.data);
    return result;
  }, null);

  const { isValid, errorFor, touch } = useFormValidation(
    options.branches ? orderReentryWithBranchSchema : orderReentrySchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );

  function bind(field: TextField) {
    return {
      id: field,
      name: field,
      value: values[field],
      onChange: (
        event: ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
    };
  }

  function toggle(
    field: "accessories" | "physicalConditions",
    value: string,
    checked: boolean,
  ) {
    setValues((current) => ({
      ...current,
      [field]: checked
        ? [...current[field], value]
        : current[field].filter((item) => item !== value),
    }));
  }

  const { customer } = original.source;

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {draft ? <input type="hidden" name="draftId" value={draft.id} /> : null}
      {within ? (
        <Alert variant="info">
          Dentro del plazo de garantía de servicio (cubre hasta el{" "}
          {original.eligibility.kind === "WITHIN"
            ? original.eligibility.expiresOn
            : null}
          ): sin cobro de diagnóstico ni mano de obra; solo repuestos nuevos.
        </Alert>
      ) : (
        <Alert variant="info">
          Fuera del plazo de garantía de servicio
          {original.eligibility.kind === "EXPIRED"
            ? ` (venció el ${original.eligibility.expiredOn})`
            : null}
          . Se registra como una orden normal, con los cobros de siempre.
        </Alert>
      )}

      <Section title="Orden original">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Summary label="Orden">
            <span className="font-mono">{original.number}</span> · Sucursal{" "}
            {original.branchName}
          </Summary>
          <Summary label="Entregada el">{original.deliveredOn}</Summary>
          <Summary label="Cliente">
            {customer.name} · {customer.documentType}{" "}
            <span className="font-mono">{customer.documentNumber}</span>
          </Summary>
          <Summary label="WhatsApp">
            <span className="font-mono">{customer.whatsapp}</span>
          </Summary>
          <Summary label="Equipo">{original.equipment}</Summary>
          {original.source.serialNumber ? (
            <Summary label="Número de serie">
              <span className="font-mono">{original.source.serialNumber}</span>
            </Summary>
          ) : null}
        </dl>
      </Section>

      <Section title="Reingreso">
        {options.branches ? (
          <Select {...bind("branchId")} label="Sucursal" required>
            <option value="">Elige la sucursal</option>
            {options.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </Select>
        ) : (
          <p className="text-sm text-fg">
            <span className="text-fg-muted">Sucursal: </span>
            {options.fixedBranchName}
          </p>
        )}
        <Textarea
          {...bind("reportedFault")}
          label="Falla reportada por el cliente"
          required
          maxLength={1000}
        />
      </Section>

      <IntakeConditionSection
        accessories={values.accessories}
        physicalConditions={values.physicalConditions}
        onToggle={toggle}
        bind={bind}
        photos={photos}
        onPhotosChange={setPhotos}
        photosError={errorFor("photos")}
        disabled={isPending}
      />

      <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        La orden queda en
        <OrderStatusBadge
          status={within ? "REINGRESO_GARANTIA_SERV" : "INGRESADO"}
        />
      </p>

      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}
      {draftError ? <Alert variant="error">{draftError}</Alert> : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Button
          variant="ghost"
          onClick={onBack}
          disabled={isPending || isSavingDraft}
          className="self-start"
        >
          Elegir otra orden
        </Button>
        <DraftFooter
          isPending={isPending}
          isSavingDraft={isSavingDraft}
          canSaveDraft
          hasPhotos={photos.length > 0}
          onSaveDraft={saveDraft}
          onCancel={onCancel}
        >
          <Button
            type="submit"
            disabled={!isValid || isSavingDraft}
            pending={isPending}
          >
            {isPending
              ? "Guardando…"
              : within
                ? "Registrar reingreso"
                : "Registrar orden"}
          </Button>
        </DraftFooter>
      </div>
    </form>
  );
}

function Summary({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="text-fg">{children}</dd>
    </div>
  );
}
