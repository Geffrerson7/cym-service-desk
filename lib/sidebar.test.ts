import { describe, expect, it } from "vitest";

import { SIDEBAR_STORAGE_KEY, sidebarInitScript } from "@/lib/sidebar";

/** Ejecuta el script en línea con un navegador simulado y devuelve el atributo aplicado. */
function runScript(stored: string | null, throws = false) {
  const attributes: Record<string, string> = {};
  const fakeLocalStorage = {
    getItem: (key: string) => {
      if (throws) throw new Error("localStorage bloqueado");
      return key === SIDEBAR_STORAGE_KEY ? stored : null;
    },
  };
  const fakeDocument = {
    documentElement: {
      setAttribute: (name: string, value: string) => {
        attributes[name] = value;
      },
    },
  };
  new Function("localStorage", "document", sidebarInitScript)(
    fakeLocalStorage,
    fakeDocument,
  );
  return attributes["data-sidebar"];
}

describe("sidebarInitScript", () => {
  it("oculta la barra lateral si la persona la ocultó antes", () => {
    expect(runScript("hidden")).toBe("hidden");
  });

  it("la deja visible si no hay preferencia o el valor no es válido", () => {
    expect(runScript(null)).toBeUndefined();
    expect(runScript("abc")).toBeUndefined();
  });

  it("no rompe la página si localStorage no está disponible (modo privado)", () => {
    expect(() => runScript(null, true)).not.toThrow();
  });
});
