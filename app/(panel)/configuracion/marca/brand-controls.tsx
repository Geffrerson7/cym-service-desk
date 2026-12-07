"use client";

import { useActionState, useEffect, useRef, useState } from "react";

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
  LOGO_REQUIREMENTS,
  validateLogoImage,
} from "@/lib/image-validation";

import { setShowBrandNameAction, updateLogoAction } from "./actions";
import { LogoPreview } from "./logo-preview";

/** "Cambiar logo": elige la imagen, la muestra en claro y oscuro y la guarda. */
export function ChangeLogoButton({
  showBrandName,
  disabled = false,
}: {
  showBrandName: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  return (
    <>
      <Button disabled={disabled} onClick={() => setOpen(true)}>
        <UploadIcon className="size-4" />
        Cambiar logo
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Cambiar logo"
        description={`Imagen ${LOGO_REQUIREMENTS} Se verá en todas las sucursales.`}
      >
        <LogoForm
          showBrandName={showBrandName}
          onSuccess={() => {
            close();
            toast.success("Logo actualizado.");
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

type FileCheck =
  | { status: "empty" }
  | { status: "checking" }
  | { status: "invalid"; error: string }
  | { status: "valid"; previewUrl: string };

function LogoForm({
  showBrandName,
  onSuccess,
  onCancel,
}: {
  showBrandName: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [check, setCheck] = useState<FileCheck>({ status: "empty" });
  const inputId = "brand-logo-file";
  const errorId = "brand-logo-error";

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
    // Misma validación que el servidor (tipo real, peso y ancho), que vuelve
    // a revisar los bytes al guardar.
    const result = validateLogoImage(new Uint8Array(await file.arrayBuffer()));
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
    const result = await updateLogoAction(previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);

  const fieldError =
    check.status === "invalid"
      ? check.error
      : state && !state.ok
        ? (state.fieldErrors?.logo ?? null)
        : null;
  const formError = state && !state.ok && !fieldError ? state.error : null;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-sm font-medium text-fg">
          Imagen del logo
        </label>
        <input
          id={inputId}
          name="logo"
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
          <LogoPreview
            imageUrl={check.previewUrl}
            showBrandName={showBrandName}
          />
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
          {isPending ? "Guardando…" : "Guardar logo"}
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
