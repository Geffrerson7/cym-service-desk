import Image from "next/image";

/** "Rosa Quispe Díaz" → "RQ" */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((word) => word[0] ?? "");
  return letters.join("").toUpperCase() || "?";
}

// Clases completas y literales (Tailwind no detecta clases concatenadas).
const SIZES = {
  sm: { box: "size-9 text-sm", px: 36 },
  lg: { box: "size-24 text-2xl", px: 96 },
} as const;

/**
 * Foto de perfil o, si no hay, las iniciales del nombre.
 * La URL es firmada y la genera el servidor; aquí nunca se construyen URLs.
 */
export function Avatar({
  name,
  url,
  size = "sm",
}: {
  name: string;
  url: string | null;
  size?: keyof typeof SIZES;
}) {
  const { box, px } = SIZES[size];
  if (url) {
    return (
      <Image
        src={url}
        alt=""
        width={px}
        height={px}
        // La URL ya viene optimizada y firmada por Cloudinary.
        unoptimized
        className={`shrink-0 rounded-full border border-line object-cover ${box}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-muted font-medium text-fg ${box}`}
    >
      {initialsOf(name)}
    </span>
  );
}
