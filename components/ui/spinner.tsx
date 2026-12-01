/**
 * Indicador de carga: un arco que gira (solo `transform`). Siempre va junto a
 * un texto ("Guardando…"), que es lo que leen los lectores de pantalla.
 * Con "reducir movimiento" queda quieto y el texto sigue indicando la espera.
 */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`size-4 shrink-0 motion-safe:animate-spin ${className ?? ""}`}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2.5"
        className="opacity-25"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
