// Versión de la aplicación que se muestra en pantalla (pie de la barra
// lateral y del login). La única fuente es "version" de package.json.

/** "1.0.0" → "v1.0.0". Lanza un error si no es una versión semántica. */
export function formatAppVersion(version: string): string {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`Versión no válida en package.json: ${version}`);
  }
  return `v${version}`;
}
