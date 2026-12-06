// Modo demo (despliegue de demostración con datos ficticios). Solo se lee en
// el servidor; DEMO_MODE nunca llega al navegador.

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}
