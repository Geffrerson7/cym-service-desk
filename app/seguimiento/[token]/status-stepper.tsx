import type { TrackingStep } from "@/lib/tracking-steps";

/*
 * Línea de progreso de la consulta: es la misma "Señal" del isotipo
 * (components/brand/logo-mark.tsx). Cada estado es un tramo en accent-ink, con
 * el mismo grosor relativo y uniones redondeadas; el paso actual muestra el
 * pulso del osciloscopio y, al llegar a "Listo para recojo", el trazo cierra
 * en el check. Se dibuja al cargar solo con motion-safe.
 */

const DRAW =
  "motion-safe:[stroke-dasharray:1] motion-safe:[stroke-dashoffset:1] motion-safe:animate-logo-draw";

const STATE_TEXT = {
  done: "completado",
  current: "paso actual",
  upcoming: "pendiente",
} as const;

export function StatusStepper({ steps }: { steps: TrackingStep[] }) {
  return (
    <ol aria-label="Progreso de tu orden" className="flex flex-col">
      {steps.map((step, index) => {
        const next = steps[index + 1];
        // Retraso de la animación según la posición (valor dinámico).
        const delay = { animationDelay: `${index * 180}ms` };
        return (
          <li
            key={step.key}
            aria-current={step.state === "current" ? "step" : undefined}
            className="flex gap-4"
          >
            <div className="flex w-8 shrink-0 flex-col items-center">
              <Marker step={step} delay={delay} />
              {next ? (
                <svg
                  viewBox="0 0 8 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="min-h-6 w-2 flex-1"
                >
                  <line
                    x1="4"
                    y1="6"
                    x2="4"
                    y2="94"
                    strokeWidth={2}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    pathLength={1}
                    style={delay}
                    className={
                      next.state === "upcoming"
                        ? "stroke-line"
                        : `stroke-accent-ink ${DRAW}`
                    }
                  />
                </svg>
              ) : null}
            </div>
            <div
              className={`flex min-h-8 flex-col justify-center gap-0.5 ${next ? "pb-5" : ""}`}
            >
              <p
                className={
                  step.state === "upcoming"
                    ? "text-fg-muted"
                    : step.state === "current"
                      ? "font-semibold text-fg"
                      : "font-medium text-fg"
                }
              >
                {step.label}
                <span className="sr-only"> ({STATE_TEXT[step.state]})</span>
              </p>
              {step.note ? (
                <p className="text-sm text-fg-muted">{step.note}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Marker({
  step,
  delay,
}: {
  step: TrackingStep;
  delay: { animationDelay: string };
}) {
  const ring =
    step.check || step.state === "current" ? (
      <circle
        cx="16"
        cy="16"
        r="14"
        strokeWidth={2}
        className="stroke-accent-ink"
      />
    ) : null;

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-8 shrink-0"
    >
      {ring}
      {step.check ? (
        // Cierre de la señal en el check.
        <path
          d="M9.5 16.5L14 21L22.5 11.5"
          strokeWidth={2.5}
          pathLength={1}
          style={delay}
          className={`stroke-accent-ink ${DRAW}`}
        />
      ) : step.state === "current" ? (
        // Pulso de diagnóstico del osciloscopio.
        <path
          d="M6 16H11L13.5 10L18 22L20.5 16H26"
          strokeWidth={2}
          pathLength={1}
          style={delay}
          className={`stroke-accent-ink ${DRAW}`}
        />
      ) : step.state === "done" ? (
        <circle cx="16" cy="16" r="6" className="fill-accent-ink" />
      ) : (
        <circle cx="16" cy="16" r="6" strokeWidth={2} className="stroke-line" />
      )}
    </svg>
  );
}
