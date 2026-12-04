"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { AVATAR_ACCEPT, AVATAR_MAX_BYTES } from "@/lib/image-validation";

import { Avatar } from "./avatar";

const ACCEPTED_TYPES = AVATAR_ACCEPT.split(",");

/** Revisión rápida en el navegador (el servidor valida los bytes reales). */
function checkFile(file: File | null): string | null {
  if (!file) return null;
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return "La foto debe ser una imagen JPG, PNG o WebP.";
  }
  if (file.size > AVATAR_MAX_BYTES)
    return "La foto no puede pesar más de 2 MB.";
  return null;
}

/**
 * Subir, cambiar o quitar una foto de perfil. Lo usa solo el ADMIN_GENERAL:
 * en "Editar" de cada cuenta del personal y en su propia cuenta.
 */
export function AvatarEditor({
  name,
  avatarUrl,
  readOnly = false,
  save,
  remove,
  onDone,
  idPrefix = "avatar",
}: {
  name: string;
  avatarUrl: string | null;
  /** Cuenta demo: puede ver, no cambiar. */
  readOnly?: boolean;
  save: (
    previous: ActionResult<null> | null,
    formData: FormData,
  ) => Promise<ActionResult<null>>;
  remove: () => Promise<ActionResult<null>>;
  /** Se llama tras guardar o quitar la foto (por ejemplo, para cerrar el modal). */
  onDone?: () => void;
  idPrefix?: string;
}) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileError = checkFile(file);
  const inputId = `${idPrefix}-file`;
  const errorId = `${idPrefix}-error`;

  // Vista previa local de la foto elegida. La URL temporal se libera al elegir
  // otra foto o al desmontar el componente.
  const previewRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function selectFile(selected: File | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url =
      selected && !checkFile(selected) ? URL.createObjectURL(selected) : null;
    previewRef.current = url;
    setFile(selected);
    setPreview(url);
  }

  const [saveState, saveAction, isSaving] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await save(previous, formData);
    if (result.ok) {
      selectFile(null);
      toast.success("Foto de perfil actualizada.");
      onDone?.();
    }
    return result;
  }, null);

  const [removeState, removeAction, isRemoving] =
    useActionState<ActionResult<null> | null>(async () => {
      const result = await remove();
      if (result.ok) {
        toast.success("Foto de perfil eliminada.");
        onDone?.();
      }
      return result;
    }, null);

  const isPending = isSaving || isRemoving;
  const serverError =
    (saveState && !saveState.ok ? saveState.error : null) ??
    (removeState && !removeState.ok ? removeState.error : null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Avatar name={name} url={preview ?? avatarUrl} size="lg" />
        <p className="text-sm text-fg-muted">
          JPG, PNG o WebP de hasta 2 MB. Se recorta en círculo, centrada en el
          rostro.
        </p>
      </div>

      <form action={saveAction} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-sm font-medium text-fg">
            Nueva foto
          </label>
          <input
            id={inputId}
            name="avatar"
            type="file"
            accept={AVATAR_ACCEPT}
            disabled={readOnly || isPending}
            aria-invalid={fileError ? true : undefined}
            aria-describedby={fileError ? errorId : undefined}
            onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
            className="block w-full text-sm text-fg-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-card file:px-4 file:text-sm file:font-medium file:text-fg hover:file:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
          />
          {fileError ? (
            <p id={errorId} className="text-sm text-danger">
              {fileError}
            </p>
          ) : null}
        </div>

        {serverError ? <Alert variant="error">{serverError}</Alert> : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            variant="secondary"
            disabled={readOnly || isRemoving || !file || Boolean(fileError)}
            pending={isSaving}
          >
            {isSaving ? "Guardando…" : "Guardar foto"}
          </Button>
          {avatarUrl ? (
            <Button
              type="submit"
              variant="ghost"
              formAction={removeAction}
              disabled={readOnly || isSaving}
              pending={isRemoving}
              className="text-danger hover:text-danger"
            >
              {isRemoving ? "Quitando…" : "Quitar foto"}
            </Button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
