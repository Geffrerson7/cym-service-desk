/*
 * Contenido del PNG de app/icon.tsx (pestaña) y app/apple-icon.tsx (pantalla
 * de inicio del celular), para ImageResponse de next/og. ImageResponse solo
 * admite estilos en línea: es la única excepción a la regla de Tailwind.
 * Colores fijos de la paleta A en tema oscuro (fondo surface, monitor fg,
 * señal accent): el PNG no puede leer los tokens de globals.css.
 */

const GRAPHITE = "#0b0f13";
const MONITOR = "#e6edf2";
const SIGNAL = "#22d3ee";

type AppIconImageProps = {
  /** Lado del PNG en px. */
  size: number;
  /** Ícono propio como data URL PNG; null = isotipo "Señal". */
  customIcon: string | null;
  /**
   * "solid" para iOS, que no acepta transparencia (la rellena de negro) y
   * redondea las esquinas por su cuenta; "rounded" para la pestaña.
   */
  shape: "solid" | "rounded";
};

export function AppIconImage({ size, customIcon, shape }: AppIconImageProps) {
  // El ícono propio en la pestaña conserva su transparencia.
  const background =
    customIcon && shape === "rounded" ? "transparent" : GRAPHITE;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background,
        borderRadius: shape === "rounded" ? size * 0.22 : 0,
      }}
    >
      {customIcon ? (
        // Satori (ImageResponse) solo dibuja <img>, no next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={customIcon} width={size} height={size} alt="" />
      ) : (
        <svg
          width={Math.round(size * 0.66)}
          height={Math.round(size * 0.66)}
          viewBox="0 -4 64 64"
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="4" y="4" width="56" height="38" rx="8" stroke={MONITOR} />
          <path d="M13 24H21L29 32L50 13" stroke={SIGNAL} />
          <path d="M24 52H40" stroke={MONITOR} />
        </svg>
      )}
    </div>
  );
}
