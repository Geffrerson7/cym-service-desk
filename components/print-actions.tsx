"use client";

import { DownloadIcon, PrinterIcon } from "@/components/icons/action-icons";
import { Button } from "@/components/ui/button";

/**
 * Imprime la página con `documentTitle` como título del documento: el
 * navegador lo usa como nombre del archivo al elegir "Guardar como PDF"
 * (por ejemplo, "TRU-000123 · Orden de servicio.pdf"). Al terminar, el título
 * vuelve a ser el de la página.
 */
function printAs(documentTitle: string) {
  const previous = document.title;
  document.title = documentTitle;
  const restore = () => {
    document.title = previous;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  window.print();
}

/**
 * "Descargar PDF" e "Imprimir": la misma vista A4, sin librerías. Lo usan el
 * comprobante de la orden y la cotización (del personal y del cliente).
 */
export function PrintActions({ documentTitle }: { documentTitle: string }) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="secondary"
          onClick={() => printAs(documentTitle)}
          aria-describedby="pdf-help"
        >
          <DownloadIcon className="size-4" />
          Descargar PDF
        </Button>
        <Button onClick={() => printAs(documentTitle)}>
          <PrinterIcon className="size-4" />
          Imprimir
        </Button>
      </div>
      <p id="pdf-help" className="text-right text-xs text-fg-muted">
        Para el PDF, elige «Guardar como PDF» como destino en la ventana de
        impresión.
      </p>
    </div>
  );
}
