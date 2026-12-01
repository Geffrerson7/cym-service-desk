"use client";

import Image from "next/image";
import { useState } from "react";

import { Dialog } from "@/components/ui/dialog";

type Photo = { id: string; thumbUrl: string; fullUrl: string };

/** Miniaturas de las fotos de evidencia; al hacer clic se amplían (HU-07, criterio 5). */
export function PhotoGallery({ photos }: { photos: Photo[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const current = openIndex === null ? null : photos[openIndex];

  return (
    <>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <button
              type="button"
              onClick={() => setOpenIndex(index)}
              aria-label={`Ampliar la foto ${index + 1}`}
              className="block w-full cursor-zoom-in rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
            >
              <Image
                src={photo.thumbUrl}
                alt=""
                width={240}
                height={240}
                // URL firmada por Cloudinary, ya optimizada.
                unoptimized
                className="aspect-square w-full rounded-lg border border-line object-cover"
              />
            </button>
          </li>
        ))}
      </ul>
      <Dialog
        open={current !== null}
        onClose={() => setOpenIndex(null)}
        size="lg"
        title={
          openIndex === null
            ? "Foto"
            : `Foto ${openIndex + 1} de ${photos.length}`
        }
      >
        {current ? (
          <Image
            src={current.fullUrl}
            alt={`Foto ${(openIndex ?? 0) + 1} del equipo recibido`}
            width={1600}
            height={1600}
            unoptimized
            className="mx-auto h-auto max-h-[70vh] w-auto rounded-lg"
          />
        ) : null}
      </Dialog>
    </>
  );
}
