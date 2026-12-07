"use client";

import {
  type ChangeEvent,
  type ReactNode,
  useActionState,
  useRef,
  useState,
  useTransition,
} from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { Radio } from "@/components/ui/radio";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { todayInLima } from "@/lib/dates";
import {
  CUSTOMER_NAME_LABELS,
  DOCUMENT_LENGTH,
  DOCUMENT_TYPE_LABELS,
  isCompleteDocument,
} from "@/lib/customer-document";
import {
  ACCESSORY_LABELS,
  ORDER_TYPE_LABELS,
  PHYSICAL_CONDITION_LABELS,
} from "@/lib/order-labels";
import {
  orderCreateSchema,
  orderCreateWithBranchSchema,
} from "@/lib/schemas/order";
import {
  isEmptyNewOrderDraft,
  type NewOrderDraftValues,
} from "@/lib/schemas/order-draft";
import type { OrderFormOptions } from "@/services/orders";

import {
  createOrderAction,
  lookupCustomerAction,
  saveOrderDraftAction,
} from "./actions";
import { type PickedPhoto, PhotoPicker } from "./photo-picker";

type DocumentType = "DNI" | "RUC";

const EMPTY = {
  type: "",
  branchId: "",
  documentType: "DNI" as DocumentType,
  documentNumber: "",
  name: "",
  whatsapp: "",
  email: "",
  equipmentTypeId: "",
  brand: "",
  model: "",
  serialNumber: "",
  reportedFault: "",
  accessories: [] as string[],
  accessoriesOther: "",
  physicalConditions: [] as string[],
  physicalNotes: "",
  // Datos de compra (solo garantía, HU-16)
  purchaseReceipt: "",
  purchaseDate: "",
  warrantyMonths: "",
  warrantyException: false,
};
type Values = typeof EMPTY;
type TextField = Exclude<
  keyof Values,
  | "accessories"
  | "physicalConditions"
  | "type"
  | "documentType"
  | "warrantyException"
>;
/** found = cliente registrado; official = nombre o razón social de RENIEC/SUNAT. */
type CustomerStatus = "idle" | "searching" | "found" | "official" | "new";

type CreatedOrder = { id: string; number: string };

/** Cliente ya registrado con el que se abre el formulario (HU-22, criterio 4). */
export type InitialCustomer = {
  documentType: DocumentType;
  documentNumber: string;
  name: string;
  whatsapp: string;
  email: string | null;
};

/** Borrador que se está continuando (sus valores, sin fotos). */
export type NewOrderDraft = { id: string; values: NewOrderDraftValues };

/**
 * Registrar una orden (HU-04 a HU-07). Se usa dentro de un modal.
 * "Guardar borrador" guarda los datos a medias, sin fotos, para continuarlos
 * desde Órdenes › Borradores (decisión del cliente posterior a docs/).
 */
export function OrderForm({
  options,
  initialCustomer,
  draft,
  onSuccess,
  onDraftSaved,
  onCancel,
}: {
  options: OrderFormOptions;
  initialCustomer?: InitialCustomer;
  draft?: NewOrderDraft;
  onSuccess: (order: CreatedOrder) => void;
  /** Tras guardar el borrador; `withPhotos`: había fotos, que no se guardan. */
  onDraftSaved?: (withPhotos: boolean) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Values>(() =>
    draft
      ? { ...EMPTY, ...draft.values }
      : initialCustomer
        ? {
            ...EMPTY,
            documentType: initialCustomer.documentType,
            documentNumber: initialCustomer.documentNumber,
            name: initialCustomer.name,
            whatsapp: initialCustomer.whatsapp,
            email: initialCustomer.email ?? "",
          }
        : EMPTY,
  );
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  // Con un cliente registrado, sus datos ya están completos (como al buscarlo).
  const [customerStatus, setCustomerStatus] = useState<CustomerStatus>(
    initialCustomer ? "found" : "idle",
  );
  const [, startLookup] = useTransition();
  const latestDocument = useRef("");
  const [isSavingDraft, startSaveDraft] = useTransition();
  const [draftError, setDraftError] = useState<string | null>(null);

  function saveDraft() {
    setDraftError(null);
    startSaveDraft(async () => {
      const result = await saveOrderDraftAction({
        kind: "NEW_ORDER",
        draftId: draft?.id,
        values,
      });
      if (result.ok) onDraftSaved?.(photos.length > 0);
      else setDraftError(result.error);
    });
  }

  const [state, formAction, isPending] = useActionState<
    ActionResult<CreatedOrder> | null,
    FormData
  >(async (previous, formData) => {
    // Las fotos viven en el estado (se pueden quitar antes de guardar).
    formData.delete("photos");
    for (const photo of photos) formData.append("photos", photo.file);
    const result = await createOrderAction(previous, formData);
    if (result.ok) onSuccess(result.data);
    return result;
  }, null);

  const needsBranch = options.branches !== null;
  const { isValid, errorFor, touch } = useFormValidation(
    needsBranch ? orderCreateWithBranchSchema : orderCreateSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );

  function set<K extends keyof Values>(field: K, value: Values[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function bind(field: TextField): BindProps {
    return {
      id: field,
      name: field,
      value: values[field],
      onChange: (
        event: ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) => set(field, event.target.value),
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

  /**
   * HU-05, criterio 5: un documento ya registrado completa nombre, WhatsApp y
   * correo. Si es un cliente nuevo, el servidor busca el nombre (RENIEC) o la
   * razón social (SUNAT) con Decolecta.
   */
  function changeDocument(documentType: DocumentType, documentNumber: string) {
    const previous = customerStatus;
    const key = `${documentType}:${documentNumber}`;
    latestDocument.current = key;
    setValues((current) => ({
      ...current,
      documentType,
      documentNumber,
      // Si cambia el documento, los datos que se autocompletaron ya no aplican.
      ...(previous === "found" ? { name: "", whatsapp: "", email: "" } : {}),
      ...(previous === "official" ? { name: "" } : {}),
    }));
    if (!isCompleteDocument(documentType, documentNumber)) {
      setCustomerStatus("idle");
      return;
    }
    setCustomerStatus("searching");
    startLookup(async () => {
      const result = await lookupCustomerAction(documentType, documentNumber);
      if (latestDocument.current !== key) return; // llegó tarde: ya cambió
      const match = result.ok ? result.data : null;
      if (match?.source === "customer") {
        setValues((current) => ({
          ...current,
          name: match.name,
          whatsapp: match.whatsapp,
          email: match.email ?? "",
        }));
        setCustomerStatus("found");
      } else if (match?.source === "official") {
        setValues((current) => ({ ...current, name: match.name }));
        setCustomerStatus("official");
      } else {
        setCustomerStatus("new");
      }
    });
  }

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {draft ? <input type="hidden" name="draftId" value={draft.id} /> : null}
      <p className="text-sm text-fg-muted">
        El número de orden y la fecha de ingreso se generan al guardar.
      </p>

      <Section title="Atención">
        <fieldset
          aria-describedby={errorFor("type") ? "type-error" : undefined}
          className="flex flex-col gap-1.5"
        >
          <legend className="mb-1.5 text-sm font-medium text-fg">
            Tipo de atención
          </legend>
          <div className="flex flex-wrap gap-x-6">
            {(["SERVICE", "WARRANTY"] as const).map((type) => (
              <Radio
                key={type}
                name="type"
                value={type}
                checked={values.type === type}
                onChange={() => {
                  set("type", type);
                  touch("type");
                }}
                onBlur={() => touch("type")}
                disabled={isPending}
              >
                {ORDER_TYPE_LABELS[type]}
              </Radio>
            ))}
          </div>
          {errorFor("type") ? (
            <p id="type-error" className="text-sm text-danger">
              {errorFor("type")}
            </p>
          ) : null}
        </fieldset>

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
      </Section>

      {values.type === "WARRANTY" ? (
        <Section title="Datos de compra (garantía)">
          <p className="text-sm text-fg-muted">
            Al guardar se calcula la vigencia desde la fecha de compra. Si está
            vigente, pasa a Evaluación de garantía; si venció, pasa a servicio
            técnico (En diagnóstico), salvo excepción aprobada por la marca.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <Input
              {...bind("purchaseReceipt")}
              label="N.° de comprobante (boleta o factura)"
              autoComplete="off"
              required
              maxLength={30}
            />
            <DateInput
              id="purchaseDate"
              name="purchaseDate"
              label="Fecha de compra"
              value={values.purchaseDate}
              onValueChange={(date) => set("purchaseDate", date)}
              onBlur={() => touch("purchaseDate")}
              error={errorFor("purchaseDate")}
              disabled={isPending}
              max={todayInLima()}
              required
            />
            <Input
              {...bind("warrantyMonths")}
              label="Plazo de garantía (meses)"
              inputMode="numeric"
              autoComplete="off"
              required
              maxLength={3}
            />
          </div>
          <Checkbox
            name="warrantyException"
            checked={values.warrantyException}
            onChange={(event) => set("warrantyException", event.target.checked)}
            disabled={isPending}
          >
            Excepción aprobada por la marca (si la garantía venció)
          </Checkbox>
        </Section>
      ) : null}

      <Section title="Cliente">
        <fieldset>
          <legend className="text-sm font-medium text-fg">
            Tipo de documento
          </legend>
          <div className="flex flex-wrap gap-x-6">
            {(["DNI", "RUC"] as const).map((documentType) => (
              <Radio
                key={documentType}
                name="documentType"
                value={documentType}
                checked={values.documentType === documentType}
                onChange={() => changeDocument(documentType, "")}
                disabled={isPending}
              >
                {DOCUMENT_TYPE_LABELS[documentType]}
              </Radio>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Input
              {...bind("documentNumber")}
              onChange={(event) =>
                changeDocument(
                  values.documentType,
                  event.target.value
                    .replace(/\D/g, "")
                    .slice(0, DOCUMENT_LENGTH[values.documentType]),
                )
              }
              label={values.documentType === "DNI" ? "DNI" : "RUC"}
              inputMode="numeric"
              autoComplete="off"
              required
              maxLength={DOCUMENT_LENGTH[values.documentType]}
              aria-describedby="document-status"
            />
            <p
              id="document-status"
              className="text-sm text-fg-muted"
              role="status"
            >
              {customerStatus === "searching" ? (
                <span className="inline-flex items-center gap-1.5">
                  <Spinner className="size-3.5" />
                  Buscando cliente…
                </span>
              ) : null}
              {customerStatus === "found"
                ? "Cliente registrado: se completaron sus datos."
                : null}
              {customerStatus === "official"
                ? values.documentType === "DNI"
                  ? "Cliente nuevo: nombre según RENIEC."
                  : "Cliente nuevo: razón social según SUNAT."
                : null}
              {customerStatus === "new"
                ? values.documentType === "DNI"
                  ? "Cliente nuevo: escribe su nombre."
                  : "Cliente nuevo: escribe la razón social."
                : null}
            </p>
          </div>
          <Input
            {...bind("name")}
            label={CUSTOMER_NAME_LABELS[values.documentType]}
            autoComplete="off"
            required
            maxLength={120}
            readOnly={
              customerStatus === "found" || customerStatus === "official"
            }
            className="read-only:bg-muted"
          />
          <Input
            {...bind("whatsapp")}
            label="WhatsApp / celular"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            required
          />
          <Input
            {...bind("email")}
            label="Correo (opcional)"
            type="email"
            inputMode="email"
            autoComplete="off"
          />
        </div>
      </Section>

      <Section title="Equipo y falla">
        <div className="grid gap-4 md:grid-cols-2">
          <Select {...bind("equipmentTypeId")} label="Tipo de equipo" required>
            <option value="">Elige el tipo de equipo</option>
            {options.equipmentTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </Select>
          <Input {...bind("brand")} label="Marca (opcional)" maxLength={60} />
          <Input {...bind("model")} label="Modelo (opcional)" maxLength={60} />
          <Input
            {...bind("serialNumber")}
            label="Número de serie (opcional)"
            maxLength={60}
          />
        </div>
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

      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}
      {draftError ? <Alert variant="error">{draftError}</Alert> : null}

      <DraftFooter
        isPending={isPending}
        isSavingDraft={isSavingDraft}
        canSaveDraft={!isEmptyNewOrderDraft(values)}
        hasPhotos={photos.length > 0}
        onSaveDraft={saveDraft}
        onCancel={onCancel}
      >
        <Button
          type="submit"
          disabled={!isValid || customerStatus === "searching" || isSavingDraft}
          pending={isPending}
        >
          {isPending ? "Guardando…" : "Registrar orden"}
        </Button>
      </DraftFooter>
    </form>
  );
}

/**
 * Botones del pie: Cancelar, "Guardar borrador" y el de registrar (children).
 * El borrador no guarda las fotos: se avisa si hay alguna elegida.
 */
export function DraftFooter({
  isPending,
  isSavingDraft,
  canSaveDraft,
  hasPhotos,
  onSaveDraft,
  onCancel,
  children,
}: {
  isPending: boolean;
  isSavingDraft: boolean;
  canSaveDraft: boolean;
  hasPhotos: boolean;
  onSaveDraft: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      {hasPhotos ? (
        <p className="text-sm text-fg-muted sm:text-right">
          El borrador no guarda las fotos: adjúntalas al registrar la orden.
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          variant="secondary"
          onClick={onCancel}
          disabled={isPending || isSavingDraft}
        >
          Cancelar
        </Button>
        <Button
          variant="secondary"
          onClick={onSaveDraft}
          disabled={!canSaveDraft || isPending}
          pending={isSavingDraft}
        >
          {isSavingDraft ? "Guardando borrador…" : "Guardar borrador"}
        </Button>
        {children}
      </div>
    </div>
  );
}

type BindProps = {
  id: string;
  name: string;
  value: string;
  onChange: (
    event: ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => void;
  onBlur: () => void;
  error: string | undefined;
  disabled: boolean;
};

/**
 * Accesorios, estado físico y fotos del ingreso (HU-07). La usan la orden
 * nueva y el reingreso (HU-30), que registra de nuevo lo que deja el cliente.
 */
export function IntakeConditionSection({
  accessories,
  physicalConditions,
  onToggle,
  bind,
  photos,
  onPhotosChange,
  photosError,
  disabled,
}: {
  accessories: string[];
  physicalConditions: string[];
  onToggle: (
    field: "accessories" | "physicalConditions",
    value: string,
    checked: boolean,
  ) => void;
  bind: (field: "accessoriesOther" | "physicalNotes") => BindProps;
  photos: PickedPhoto[];
  onPhotosChange: (photos: PickedPhoto[]) => void;
  photosError: string | undefined;
  disabled: boolean;
}) {
  return (
    <Section title="Accesorios y estado físico">
      <fieldset>
        <legend className="text-sm font-medium text-fg">Accesorios</legend>
        <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
          {Object.entries(ACCESSORY_LABELS).map(([value, label]) => (
            <Checkbox
              key={value}
              name="accessories"
              value={value}
              checked={accessories.includes(value)}
              onChange={(event) =>
                onToggle("accessories", value, event.target.checked)
              }
              disabled={disabled}
            >
              {label}
            </Checkbox>
          ))}
        </div>
      </fieldset>
      {accessories.includes("OTHER") ? (
        <Input
          {...bind("accessoriesOther")}
          label="¿Qué otros accesorios?"
          required
          maxLength={120}
        />
      ) : null}

      <fieldset>
        <legend className="text-sm font-medium text-fg">Estado físico</legend>
        <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
          {Object.entries(PHYSICAL_CONDITION_LABELS).map(([value, label]) => (
            <Checkbox
              key={value}
              name="physicalConditions"
              value={value}
              checked={physicalConditions.includes(value)}
              onChange={(event) =>
                onToggle("physicalConditions", value, event.target.checked)
              }
              disabled={disabled}
            >
              {label}
            </Checkbox>
          ))}
        </div>
      </fieldset>
      <Textarea
        {...bind("physicalNotes")}
        label="Observaciones (opcional)"
        maxLength={500}
        rows={2}
      />

      <PhotoPicker
        photos={photos}
        onChange={onPhotosChange}
        disabled={disabled}
        error={photosError}
      />
    </Section>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 border-t border-line pt-5 first-of-type:border-t-0 first-of-type:pt-0">
      <h3 className="text-base font-semibold text-fg">{title}</h3>
      {children}
    </section>
  );
}
