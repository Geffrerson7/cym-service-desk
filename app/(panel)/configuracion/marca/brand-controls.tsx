"use client";

import {
  type ReactNode,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";

import { UploadIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import {
  BRAND_IMAGE_ACCEPT,
  ICON_REQUIREMENTS,
  type ImageSize,
  LOGO_REQUIREMENTS,
  validateIconImage,
  validateLogoImage,
} from "@/lib/image-validation";

import {
  setShowBrandNameAction,
  updateIconAction,
  updateLogoAction,
} from "./actions";
import { IconPreview } from "./icon-preview";
import { LogoPreview } from "./logo-preview";

/** "Cambiar logo": elige la imagen, la muestra en claro y oscuro y la guarda. */
export function ChangeLogoButton({
  showBrandName,
  disabled = false,
}: {
  showBrandName: boolean;
  disabled?: boolean;
}) {
  return (
    <ChangeBrandImageButton
      label="Cambiar logo"
      description={`Imagen ${LOGO_REQUIREMENTS} Se verá en todas las sucursales.`}
      successMessage="Logo actualizado."
      disabled={disabled}
      form={(done, cancel) => (
        <BrandImageForm
          field="logo"
          inputLabel="Imagen del logo"
          submitLabel="Guardar logo"
          validate={validateLogoImage}
          action={updateLogoAction}
          preview={(url) => (
            <LogoPreview imageUrl={url} showBrandName={showBrandName} />
          )}
          onSuccess={done}
          onCancel={cancel}
        />
      )}
    />
  );
}

/** "Cambiar ícono" (HU-35): vista previa en la pestaña y en el celular. */
export function ChangeIconButton({ disabled = false }: { disabled?: boolean }) {
  return (
    <ChangeBrandImageButton
      label="Cambiar ícono"
      description={`Imagen ${ICON_REQUIREMENTS} Las pestañas abiertas lo mostrarán al recargar la página.`}
      successMessage="Ícono actualizado."
      disabled={disabled}
      form={(done, cancel) => (
        <BrandImageForm
          field="icon"
          inputLabel="Imagen del ícono"
          submitLabel="Guardar ícono"
          validate={validateIconImage}
          action={updateIconAction}
          preview={(url) => <IconPreview imageUrl={url} />}
          onSuccess={done}
          onCancel={cancel}
        />
      )}
    />
  );
}

function ChangeBrandImageButton({
  label,
  description,
  successMessage,
  disabled,
  form,
}: {
  label: string;
  description: string;
  successMessage: string;
  disabled: boolean;
  form: (onSuccess: () => void, onCancel: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  return (
    <>
      <Button disabled={disabled} onClick={() => setOpen(true)}>
        <UploadIcon className="size-4" />
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={label}
        description={description}
      >
        {form(() => {
          close();
          toast.success(successMessage);
        }, close)}
      </Dialog>
    </>
  );
}

type FileCheck =
  | { status: "empty" }
  | { status: "checking" }
  | { status: "invalid"; error: string }
  | { status: "valid"; previewUrl: string };

function BrandImageForm({
  field,
  inputLabel,
  submitLabel,
  validate,
  action,
  preview,
  onSuccess,
  onCancel,
}: {
  /** Nombre del campo del archivo y clave de fieldErrors. */
  field: "logo" | "icon";
  inputLabel: string;
  submitLabel: string;
  validate: (
    bytes: Uint8Array,
  ) => { ok: true; size: ImageSize } | { ok: false; error: string };
  action: (
    previous: ActionResult<null> | null,
    formData: FormData,
  ) => Promise<ActionResult<null>>;
  preview: (url: string) => ReactNode;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [check, setCheck] = useState<FileCheck>({ status: "empty" });
  const inputId = `brand-${field}-file`;
  const errorId = `brand-${field}-error`;

  // La URL temporal de la vista previa se libera al elegir otra o al cerrar.
  const previewRef = useRef<string | null>(null);
  // Evita que una revisión lenta pise la del archivo elegido después.
  const selectionRef = useRef(0);
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  async function selectFile(file: File | null) {
    const selection = ++selectionRef.current;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    if (!file) {
      setCheck({ status: "empty" });
      return;
    }
    setCheck({ status: "checking" });
    // Misma validación que el servidor (tipo real, peso y medidas), que vuelve
    // a revisar los bytes al guardar.
    const result = validate(new Uint8Array(await file.arrayBuffer()));
    if (selection !== selectionRef.current) return;
    if (!result.ok) {
      setCheck({ status: "invalid", error: result.error });
      return;
    }
    const url = URL.createObjectURL(file);
    previewRef.current = url;
    setCheck({ status: "valid", previewUrl: url });
  }

  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await action(previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);

  const fieldError =
    check.status === "invalid"
      ? check.error
      : state && !state.ok
        ? (state.fieldErrors?.[field] ?? null)
        : null;
  const formError = state && !state.ok && !fieldError ? state.error : null;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-sm font-medium text-fg">
          {inputLabel}
        </label>
        <input
          id={inputId}
          name={field}
          type="file"
          accept={BRAND_IMAGE_ACCEPT}
          required
          disabled={isPending}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? errorId : undefined}
          onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
          className="block w-full text-sm text-fg-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-card file:px-4 file:text-sm file:font-medium file:text-fg hover:file:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
        />
        {fieldError ? (
          <p id={errorId} className="text-sm text-danger">
            {fieldError}
          </p>
        ) : null}
      </div>

      {check.status === "checking" ? (
        <p className="inline-flex items-center gap-2 text-sm text-fg-muted">
          <Spinner />
          Revisando imagen…
        </p>
      ) : null}

      {check.status === "valid" ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-fg">Vista previa</p>
          {preview(check.previewUrl)}
        </div>
      ) : null}

      {formError ? <Alert variant="error">{formError}</Alert> : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={check.status !== "valid"}
          pending={isPending}
        >
          {isPending ? "Guardando…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/**
 * Interruptor "Mostrar el nombre junto al logo" (HU-34, criterio 4).
 * Se guarda al cambiarlo.
 */
export function ShowBrandNameToggle({
  checked,
  disabled = false,
}: {
  checked: boolean;
  disabled?: boolean;
}) {
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await setShowBrandNameAction(previous, formData);
    if (result.ok) {
      toast.success(
        formData.get("showBrandName") === "true"
          ? "El nombre se muestra junto al logo."
          : "El nombre ya no se muestra junto al logo.",
      );
    }
    return result;
  }, null);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-2">
      {/* El valor que se envía es el contrario al actual. */}
      <input type="hidden" name="showBrandName" value={String(!checked)} />
      <div className="flex items-center gap-3">
        <Checkbox
          checked={checked}
          disabled={disabled || isPending}
          onChange={() => formRef.current?.requestSubmit()}
        >
          Mostrar el nombre junto al logo
        </Checkbox>
        {isPending ? (
          <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
            <Spinner />
            Guardando…
          </span>
        ) : null}
      </div>
      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}
    </form>
  );
}
