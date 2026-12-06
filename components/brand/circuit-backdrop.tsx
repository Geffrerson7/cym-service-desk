/*
 * Fondo de la vitrina (inicio de sesión): una placa de circuito impreso.
 * El formulario es el "chip": las pistas llegan desde los bordes con
 * quiebres a 45° y terminan en él; las vías (pads redondos) marcan las
 * uniones. Por algunas pistas viajan pulsos de corriente hacia el formulario.
 * Decorativo (aria-hidden), sin eventos del puntero y solo con tokens.
 * Con prefers-reduced-motion los pulsos no se muestran: la placa queda quieta.
 */

/** Pistas que llegan al formulario (el centro del lienzo de 1440 × 900). */
const TRACES = [
  "M0 180H180L260 260H420L470 310H560",
  "M0 420H300L340 380H560",
  "M0 560H140L190 510H560",
  "M80 900V760L160 680H400L460 620H560",
  "M240 0V120L320 200H480L540 260V300",
  "M720 0V160L760 200V250",
  "M1180 0V140L1100 220H940L900 260V300",
  "M1440 220H1250L1180 290H1010L960 340H880",
  "M1440 470H1120L1080 430H880",
  "M1440 640H1300L1250 590H880",
  "M1360 900V780L1270 690H1040L990 640H880",
  "M640 900V780L680 740V650",
  "M820 900V820L760 760V650",
] as const;

/** Pistas sueltas, sin conexión, para dar textura a la placa. */
const STUBS = [
  "M60 60H140L180 100",
  "M1300 60H1380",
  "M1320 860H1400",
  "M40 790H120",
  "M560 60H620L650 90",
  "M1020 850H1100L1130 820",
] as const;

/** Vías en los quiebres y en los extremos sueltos. */
const VIAS = [
  [260, 260],
  [340, 380],
  [190, 510],
  [160, 680],
  [320, 200],
  [760, 200],
  [1100, 220],
  [1180, 290],
  [1080, 430],
  [1250, 590],
  [1270, 690],
  [680, 740],
  [760, 760],
  [180, 100],
  [1380, 60],
  [1320, 860],
  [120, 790],
  [650, 90],
  [1130, 820],
] as const;

/**
 * Pulsos de corriente: índice de la pista y clases de duración y retraso
 * (literales, para que Tailwind las detecte).
 */
const PULSES = [
  { trace: 0, timing: "[animation-duration:6s] [animation-delay:0.4s]" },
  { trace: 3, timing: "[animation-duration:7s] [animation-delay:2.2s]" },
  { trace: 7, timing: "[animation-duration:6.5s] [animation-delay:1.1s]" },
  { trace: 10, timing: "[animation-duration:7.5s] [animation-delay:3.4s]" },
  { trace: 5, timing: "[animation-duration:4.5s] [animation-delay:2.8s]" },
  { trace: 12, timing: "[animation-duration:5s] [animation-delay:4.6s]" },
] as const;

export function CircuitBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Brillo detrás del formulario. */}
      <div className="absolute top-1/2 left-1/2 size-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-3xl" />

      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="absolute inset-0 size-full [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_100%)]"
      >
        {/* Pistas de cobre. */}
        <g strokeWidth="2" className="stroke-line">
          {TRACES.map((d) => (
            <path key={d} d={d} />
          ))}
          {STUBS.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>

        {/* Vías. */}
        <g strokeWidth="2" className="fill-surface stroke-line">
          {VIAS.map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5" />
          ))}
        </g>

        {/* Pulsos de corriente hacia el formulario. */}
        <g strokeWidth="3" className="stroke-accent-ink motion-reduce:hidden">
          {PULSES.map(({ trace, timing }) => (
            <path
              key={trace}
              d={TRACES[trace]}
              pathLength={1}
              className={`opacity-0 [stroke-dasharray:0.06_0.94] [stroke-dashoffset:1] motion-safe:animate-circuit-pulse ${timing}`}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}
