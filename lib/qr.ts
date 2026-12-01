// Código QR del enlace de seguimiento, en SVG (nítido en pantalla y en papel).
// Se genera en el servidor: no se envía JavaScript de QR al navegador.

import QRCode from "qrcode";

/** SVG del QR (negro sobre blanco, para que cualquier lector lo escanee). */
export function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
  });
}
