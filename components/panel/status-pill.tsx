/** Estado activo/desactivado de sucursales y cuentas (no es un estado de orden). */
export function StatusPill({
  active,
  activeLabel = "Activa",
  inactiveLabel = "Desactivada",
}: {
  active: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
}) {
  return active ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-0.5 text-xs font-medium text-fg">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
      {activeLabel}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-muted px-2.5 py-0.5 text-xs font-medium text-fg-muted">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-fg-muted" />
      {inactiveLabel}
    </span>
  );
}
