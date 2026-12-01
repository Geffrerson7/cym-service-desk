"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";

import { CloseIcon } from "@/components/icons/close-icon";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** "md" para formularios cortos; "lg" para formularios en dos columnas. */
  size?: "md" | "lg";
  children: ReactNode;
};

// Clases completas y literales (Tailwind no detecta clases concatenadas).
const WIDTHS = { md: "max-w-lg", lg: "max-w-4xl" } as const;

/**
 * Modal accesible sobre el <dialog> nativo: atrapa el foco, cierra con Esc,
 * bloquea el fondo y devuelve el foco al botón que lo abrió.
 * El contenido solo se monta mientras está abierto (cada apertura empieza limpia).
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  size = "md",
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Esc y dialog.close() disparan "close".
      onClose={onClose}
      // Clic en el fondo (fuera del contenido) cierra el modal.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] rounded-2xl border border-line bg-card p-0 text-fg backdrop:bg-overlay ${WIDTHS[size]}`}
    >
      {open ? (
        <div className="flex max-h-[85vh] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div>
              <h2 id={titleId} className="text-lg font-semibold text-fg">
                {title}
              </h2>
              {description ? (
                <p id={descriptionId} className="mt-1 text-sm text-fg-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
            >
              <CloseIcon className="size-5" />
            </button>
          </header>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
