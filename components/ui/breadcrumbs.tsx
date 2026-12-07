import Link from "next/link";

import { ChevronRightIcon } from "@/components/icons/action-icons";
import { type Crumb, parentCrumb } from "@/lib/breadcrumbs";

const FOCUS =
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none";

/**
 * Migas de pan de la zona privada. Desde `md:` muestran la ruta completa
 * (Inicio › Órdenes › TRU-000123); en el celular, solo el nivel anterior
 * (← Órdenes). El último nivel es la pantalla actual (aria-current="page").
 * No se imprimen.
 */
export function Breadcrumbs({ items }: { items: readonly Crumb[] }) {
  const parent = parentCrumb(items);
  return (
    <nav aria-label="Ruta de navegación" className="print:hidden">
      {parent ? (
        <Link
          href={parent.href}
          className={`inline-flex min-h-11 items-center gap-1 rounded-lg text-sm font-medium text-accent-ink hover:underline md:hidden ${FOCUS}`}
        >
          <span aria-hidden="true">←</span> {parent.label}
        </Link>
      ) : null}
      <ol className="hidden flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-fg-muted md:flex">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li
              key={`${index}-${item.label}`}
              className="flex min-w-0 items-center gap-1.5"
            >
              {index > 0 ? (
                <ChevronRightIcon className="size-3.5 shrink-0" />
              ) : null}
              {current ? (
                <span
                  aria-current="page"
                  className="max-w-64 truncate font-medium text-fg"
                >
                  {item.label}
                </span>
              ) : item.href ? (
                <Link
                  href={item.href}
                  className={`rounded hover:text-fg hover:underline ${FOCUS}`}
                >
                  {item.label}
                </Link>
              ) : (
                <span>{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
