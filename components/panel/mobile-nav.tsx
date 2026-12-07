"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { CloseIcon } from "@/components/icons/close-icon";
import { MenuIcon } from "@/components/icons/nav-icons";
import type { NavItem } from "@/lib/navigation";

import { NavLinks } from "./nav-links";

/**
 * En el celular, la barra lateral se abre como un panel desde la izquierda.
 * Usa el <dialog> nativo: atrapa el foco, cierra con Esc o clic fuera
 * y devuelve el foco al botón del menú.
 */
export function MobileNav({
  items,
  brand,
  footer,
}: {
  items: NavItem[];
  /** Logo que se muestra arriba del panel. */
  brand: ReactNode;
  /** Pie del panel (el usuario actual y cerrar sesión), como la barra lateral. */
  footer?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir el menú"
        aria-expanded={open}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none md:hidden"
      >
        <MenuIcon className="size-6" />
      </button>
      <dialog
        ref={ref}
        aria-label="Menú"
        onClose={close}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-line bg-card p-0 text-fg backdrop:bg-overlay md:hidden"
      >
        {open ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              {brand}
              <button
                type="button"
                onClick={close}
                aria-label="Cerrar el menú"
                className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
              >
                <CloseIcon className="size-5" />
              </button>
            </div>
            <nav
              aria-label="Menú principal"
              className="flex-1 overflow-y-auto p-3"
            >
              <NavLinks items={items} onNavigate={close} />
            </nav>
            {footer ? (
              <div className="border-t border-line p-3">{footer}</div>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}
