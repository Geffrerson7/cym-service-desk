"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { removeAvatarAction, updateAvatarAction } from "@/app/(panel)/actions";
import { CameraIcon } from "@/components/icons/user-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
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

/** Foto de perfil en la barra superior: al hacer clic se puede cambiar o quitar. */
export function ProfilePhotoButton({
  name,
  avatarUrl,
  readOnly,
}: {
  name: string;
  avatarUrl: string | null;
  /** Cuenta demo: puede ver, no cambiar. */
  readOnly: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Cambiar mi foto de perfil"
        className="group relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
      >
        <Avatar name={name} url={avatarUrl} />
        <span
          aria-hidden="true"
          className="absolute right-0 bottom-0 inline-flex size-5 items-center justify-center rounded-full border border-line bg-card text-fg-muted transition-colors group-hover:text-fg"
        >
          <CameraIcon className="size-3" />
        </span>
      </button>
      <Dialog
        open={open}
        onClose={close}
        title="Foto de perfil"
        description="JPG, PNG o WebP de hasta 2 MB. Se recorta en círculo, centrada en el rostro."
      >
        <ProfilePhotoForm
          name={name}
          avatarUrl={avatarUrl}
          readOnly={readOnly}
          onDone={close}
        />
      </Dialog>
    </>
  );
}

function ProfilePhotoForm({
  name,
  avatarUrl,
  readOnly,
  onDone,
}: {
  name: string;
  avatarUrl: string | null;
  readOnly: boolean;
  onDone: () => void;
}) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileError = checkFile(file);

  // Vista previa local de la foto elegida. La URL temporal se libera al elegir
  // otra foto o al cerrar el modal.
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
    const result = await updateAvatarAction(previous, formData);
    if (result.ok) {
      onDone();
      toast.success("Foto de perfil actualizada.");
    }
    return result;
  }, null);

  const [removeState, removeAction, isRemoving] =
    useActionState<ActionResult<null> | null>(async () => {
      const result = await removeAvatarAction();
      if (result.ok) {
        onDone();
        toast.success("Foto de perfil eliminada.");
      }
      return result;
    }, null);

  const isPending = isSaving || isRemoving;
  const serverError =
    (saveState && !saveState.ok ? saveState.error : null) ??
    (removeState && !removeState.ok ? removeState.error : null);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex justify-center">
        <Avatar name={name} url={preview ?? avatarUrl} size="lg" />
      </div>

      {readOnly ? (
        <Alert variant="info">La cuenta demo es de solo lectura.</Alert>
      ) : null}

      <form action={saveAction} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="avatar" className="text-sm font-medium text-fg">
            Nueva foto
          </label>
          <input
            id="avatar"
            name="avatar"
            type="file"
            accept={AVATAR_ACCEPT}
            disabled={readOnly || isPending}
            aria-invalid={fileError ? true : undefined}
            aria-describedby={fileError ? "avatar-error" : undefined}
            onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
            className="block w-full text-sm text-fg-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-card file:px-4 file:text-sm file:font-medium file:text-fg hover:file:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
          />
          {fileError ? (
            <p id="avatar-error" className="text-sm text-danger">
              {fileError}
            </p>
          ) : null}
        </div>

        {serverError ? <Alert variant="error">{serverError}</Alert> : null}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onDone} disabled={isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={readOnly || isRemoving || !file || Boolean(fileError)}
            pending={isSaving}
          >
            {isSaving ? "Guardando…" : "Guardar foto"}
          </Button>
        </div>
      </form>

      {avatarUrl ? (
        <form
          action={removeAction}
          className="flex flex-col gap-2 border-t border-line pt-4"
        >
          <p className="text-sm text-fg-muted">
            Si quitas la foto, se mostrarán tus iniciales.
          </p>
          <div>
            <Button
              type="submit"
              variant="ghost"
              disabled={readOnly || isSaving}
              pending={isRemoving}
              className="-ml-2 text-danger hover:text-danger"
            >
              {isRemoving ? "Quitando…" : "Quitar foto"}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
