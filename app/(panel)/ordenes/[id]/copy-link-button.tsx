"use client";

import { CopyIcon } from "@/components/icons/action-icons";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** "Copiar enlace" de seguimiento, para enviarlo por WhatsApp (HU-09, criterio 4). */
export function CopyLinkButton({ url }: { url: string }) {
  const toast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado. Ya puedes pegarlo en WhatsApp.");
    } catch {
      toast.error("No se pudo copiar. Selecciona el enlace y cópialo a mano.");
    }
  }

  return (
    <Button variant="secondary" onClick={copy}>
      <CopyIcon className="size-4" />
      Copiar enlace
    </Button>
  );
}
