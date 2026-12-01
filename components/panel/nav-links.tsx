"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";

import { NAV_ICONS } from "@/components/icons/nav-icons";
import {
  NAV_SECTION_LABELS,
  type NavItem,
  type NavSection,
} from "@/lib/navigation";

const SECTIONS: NavSection[] = ["operation", "settings"];

function isActivePath(pathname: string, href: string): boolean {
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Menú de la barra lateral, agrupado por sección y con íconos.
 * Las opciones ya vienen filtradas por rol desde el servidor.
 */
export function NavLinks({
  items,
  onNavigate,
}: {
  items: NavItem[];
  /** Se llama al elegir una opción (el panel del celular se cierra). */
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  // Ids únicos: la barra lateral y el panel del celular pueden estar a la vez en el HTML.
  const idPrefix = useId();

  return (
    <div className="flex flex-col gap-5">
      {SECTIONS.map((section) => {
        const sectionItems = items.filter((item) => item.section === section);
        if (sectionItems.length === 0) return null;
        const headingId = `${idPrefix}-${section}`;
        return (
          <div key={section} className="flex flex-col gap-1">
            <h2
              id={headingId}
              className="px-3 pb-1 text-xs font-medium tracking-wide text-fg-muted uppercase"
            >
              {NAV_SECTION_LABELS[section]}
            </h2>
            <ul aria-labelledby={headingId} className="flex flex-col gap-0.5">
              {sectionItems.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const isActive = isActivePath(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={
                        isActive
                          ? "flex min-h-11 items-center gap-3 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
                          : "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
                      }
                    >
                      <Icon className="size-5 shrink-0" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
