import { formatAppVersion } from "@/lib/app-version";

import packageJson from "../package.json";

/**
 * Versión de la aplicación ("v1.0.0"), leída de package.json en el servidor.
 * Solo se usa en Server Components: al navegador llega únicamente el texto,
 * no el resto de package.json.
 */
export function AppVersion({ className }: { className?: string }) {
  return (
    <p className={`text-xs text-fg-muted ${className ?? ""}`}>
      <span className="sr-only">Versión </span>
      <span className="font-mono">{formatAppVersion(packageJson.version)}</span>
    </p>
  );
}
