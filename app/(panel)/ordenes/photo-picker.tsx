"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { CloseIcon } from "@/components/icons/close-icon";
import { Spinner } from "@/components/ui/spinner";
import { shrinkPhoto } from "@/lib/client-image";
import {
  EVIDENCE_ACCEPT,
  EVIDENCE_MAX_BYTES,
  EVIDENCE_MAX_PHOTOS,
} from "@/lib/image-validation";

const ACCEPTED_TYPES = EVIDENCE_ACCEPT.split(",");

export type PickedPhoto = { id: number; file: File; previewUrl: string };

/**
 * Fotos de evidencia antes de guardar la orden (HU-07, criterio 5): se pueden
 * tomar con la cámara o elegir de archivos, y quitar antes de guardar.
 */
export function PhotoPicker({
  photos,
  onChange,
  disabled,
  error,
}: {
  photos: PickedPhoto[];
  onChange: (photos: PickedPhoto[]) => void;
  disabled: boolean;
  /** Error del servidor para las fotos. */
  error?: string;
}) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const nextId = useRef(0);

  // Libera las URLs temporales de las vistas previas al cerrar el formulario.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(
    () => () => {
      for (const photo of photosRef.current) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    },
    [],
  );

  async function addFiles(files: File[]) {
    setLocalError(null);
    const room = EVIDENCE_MAX_PHOTOS - photos.length;
    if (files.length > room) {
      setLocalError(`Puedes adjuntar hasta ${EVIDENCE_MAX_PHOTOS} fotos.`);
    }
    const accepted: File[] = [];
    for (const file of files.slice(0, Math.max(room, 0))) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setLocalError("Las fotos deben ser imágenes JPG, PNG o WebP.");
      } else if (file.size > EVIDENCE_MAX_BYTES) {
        setLocalError("Cada foto puede pesar hasta 5 MB.");
      } else {
        accepted.push(file);
      }
    }
    if (accepted.length === 0) return;

    setIsProcessing(true);
    const shrunk = await Promise.all(accepted.map(shrinkPhoto));
    setIsProcessing(false);
    onChange([
      ...photos,
      ...shrunk.map((file) => {
        nextId.current += 1;
        return {
          id: nextId.current,
          file,
          previewUrl: URL.createObjectURL(file),
        };
      }),
    ]);
  }

  function remove(id: number) {
    const photo = photos.find((item) => item.id === id);
    if (photo) URL.revokeObjectURL(photo.previewUrl);
    onChange(photos.filter((item) => item.id !== id));
  }

  const shownError = localError ?? error;
  const isFull = photos.length >= EVIDENCE_MAX_PHOTOS;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="photos-input" className="text-sm font-medium text-fg">
          Fotos del equipo (opcional)
        </label>
        <p id="photos-help" className="text-sm text-fg-muted">
          Hasta {EVIDENCE_MAX_PHOTOS} fotos JPG, PNG o WebP de hasta 5 MB. Al
          guardar la orden ya no se pueden borrar ni cambiar. El cliente no las
          ve.
        </p>
        <input
          id="photos-input"
          type="file"
          accept={EVIDENCE_ACCEPT}
          multiple
          disabled={disabled || isFull || isProcessing}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={
            shownError ? "photos-help photos-error" : "photos-help"
          }
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            // Permite volver a elegir el mismo archivo después de quitarlo.
            event.target.value = "";
            void addFiles(files);
          }}
          className="block w-full text-sm text-fg-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-card file:px-4 file:text-sm file:font-medium file:text-fg hover:file:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
        />
        {isProcessing ? (
          <p
            className="inline-flex items-center gap-1.5 text-sm text-fg-muted"
            role="status"
          >
            <Spinner className="size-3.5" />
            Preparando fotos…
          </p>
        ) : null}
        {shownError ? (
          <p id="photos-error" className="text-sm text-danger">
            {shownError}
          </p>
        ) : null}
      </div>

      {photos.length > 0 ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative">
              <Image
                src={photo.previewUrl}
                alt={`Foto ${index + 1} del equipo`}
                width={160}
                height={160}
                unoptimized
                className="aspect-square w-full rounded-lg border border-line object-cover"
              />
              <button
                type="button"
                onClick={() => remove(photo.id)}
                disabled={disabled}
                aria-label={`Quitar la foto ${index + 1}`}
                className="absolute -top-2 -right-2 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="inline-flex size-7 items-center justify-center rounded-full border border-line bg-card shadow-sm hover:bg-muted">
                  <CloseIcon className="size-4" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
