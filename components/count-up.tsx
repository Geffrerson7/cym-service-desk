"use client";

import { useEffect, useRef } from "react";

import { formatPEN } from "@/lib/money";

/** Cómo se muestra la cifra (una función no puede pasar del servidor al cliente). */
export type CountUpFormat = "integer" | "pen";

function format(value: number, kind: CountUpFormat): string {
  return kind === "pen" ? formatPEN(value) : String(value);
}

/**
 * Cifra que cuenta desde 0 hasta su valor al aparecer (panel de Inicio). El
 * servidor pinta el valor final: sin JavaScript o con "reducir movimiento" se
 * ve el número correcto desde el principio. Los lectores de pantalla leen
 * siempre el valor final.
 *
 * Rendimiento: cada cuadro cambia el texto directamente en el DOM, sin estado
 * de React, así que no vuelve a renderizar el componente 60 veces por segundo.
 */
export function CountUp({
  value,
  format: kind = "integer",
  durationMs = 1100,
  delayMs = 0,
  className,
}: {
  /** Entero (cantidad o céntimos). */
  value: number;
  format?: CountUpFormat;
  durationMs?: number;
  delayMs?: number;
  className?: string;
}) {
  const visible = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = visible.current;
    if (!element) return;
    // El texto lo maneja este efecto (no React): siempre parte del valor actual.
    element.textContent = format(value, kind);
    if (
      value === 0 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    element.textContent = format(0, kind);
    let start: number | null = null;
    let frame = requestAnimationFrame(function tick(time) {
      start ??= time + delayMs;
      const progress = Math.min(Math.max((time - start) / durationMs, 0), 1);
      // Desacelera al final (ease-out cúbico).
      const eased = 1 - (1 - progress) ** 3;
      element.textContent = format(Math.round(value * eased), kind);
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      // Si se interrumpe (por ejemplo, al cambiar de filtro), deja el valor final.
      element.textContent = format(value, kind);
    };
  }, [value, kind, durationMs, delayMs]);

  return (
    <span className={className}>
      <span ref={visible} aria-hidden="true">
        {format(value, kind)}
      </span>
      <span className="sr-only">{format(value, kind)}</span>
    </span>
  );
}
