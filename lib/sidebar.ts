export const SIDEBAR_STORAGE_KEY = "sidebar";

/** Atributo en <html>: "hidden" oculta la barra lateral (desde md:). */
export const SIDEBAR_ATTRIBUTE = "data-sidebar";

/**
 * Script en línea para <head>: si la persona ocultó la barra lateral, la oculta
 * antes del primer pintado (sin parpadeo). Mismo patrón que themeInitScript.
 */
export const sidebarInitScript = `(function(){try{if(localStorage.getItem("${SIDEBAR_STORAGE_KEY}")==="hidden"){document.documentElement.setAttribute("${SIDEBAR_ATTRIBUTE}","hidden")}}catch(e){}})()`;
