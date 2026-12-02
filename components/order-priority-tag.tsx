/**
 * Marca "Prioridad" de un reingreso por garantía de servicio (HU-12, criterio 3).
 * Con texto y borde (nunca solo color), en accent-ink para AA en ambos temas.
 */
export function OrderPriorityTag() {
  return (
    <span className="inline-flex items-center rounded-full border border-accent-ink px-2 py-0.5 font-sans text-xs font-semibold whitespace-nowrap text-accent-ink">
      Prioridad
    </span>
  );
}
