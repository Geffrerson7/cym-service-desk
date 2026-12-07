---
name: design-system
description: Sistema de diseño completo del proyecto - tokens de color, modo oscuro, badges de estado, tipografía, accesibilidad, componentes base, marca "Señal", animación y fases de diseño. Úsala antes de crear o modificar cualquier pantalla, componente, layout, estilo o clase de Tailwind.
---

# Sistema de diseño

Las reglas esenciales están resumidas en `AGENTS.md` ("Diseño y estilos"). Aquí está el detalle completo.

## Estrategia (95% Tailwind / 5% CSS global)

- Usa clases de **Tailwind** para toda la maquetación, espaciado, tipografía y estados interactivos.
- `app/globals.css` es el único archivo CSS. Contiene solo tokens de color, el variant `dark`, la página de impresión (`@page`) y estilos base de `body`. Prohibidos los `.module.css`, otros `.css` y `style={{}}` (salvo valores realmente dinámicos, como un ancho calculado).
- Tailwind 4 se configura **solo en CSS** (`@theme`), compilado con el loader `@tailwindcss/turbopack` de `next.config.ts`. No crees `tailwind.config.*` ni `postcss.config.*`.
- Las clases deben aparecer **completas y literales** en el código (`"bg-emerald-100"`), nunca construidas por concatenación (`` `bg-${color}-100` ``), porque Tailwind no las detecta.

## Tokens semánticos

Los colores de la interfaz salen siempre de estos tokens; no uses `bg-white`, `text-black`, `bg-zinc-*` ni colores fijos en componentes. Se definen en `:root` (claro) y `[data-theme="dark"]` (oscuro) y se exponen en `@theme inline`.

| Token                     | Clase de ejemplo                                            | Uso                                                                                                                                                                   |
| ------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `surface`                 | `bg-surface`                                                | Fondo de la página                                                                                                                                                    |
| `card`                    | `bg-card`                                                   | Tarjetas, tablas, modales, formularios                                                                                                                                |
| `muted`                   | `bg-muted`                                                  | Fondos secundarios: cabeceras de tabla, hover de filas, inputs deshabilitados                                                                                         |
| `line`                    | `border-line`, `divide-line`                                | Bordes y separadores                                                                                                                                                  |
| `fg`                      | `text-fg`                                                   | Texto principal                                                                                                                                                       |
| `fg-muted`                | `text-fg-muted`                                             | Texto secundario, ayudas, placeholders                                                                                                                                |
| `accent` / `accent-hover` | `bg-accent hover:bg-accent-hover`                           | **Solo rellenos**: botón principal, chip o pestaña activa                                                                                                             |
| `accent-fg`               | `text-accent-fg`                                            | Texto sobre `bg-accent`                                                                                                                                               |
| `accent-ink`              | `text-accent-ink`, `border-accent-ink`, `stroke-accent-ink` | Acento como texto, enlace, línea, ícono o barra de progreso sobre `surface`/`card`. Nunca uses `text-accent` ni `border-accent`: en tema claro el cian no llega a 3:1 |
| `danger` / `danger-fg`    | `bg-danger text-danger-fg`, `text-danger`                   | Acciones destructivas y errores de validación                                                                                                                         |
| `ring`                    | `focus-visible:ring-ring`                                   | Anillo de foco                                                                                                                                                        |
| `overlay`                 | `backdrop:bg-overlay`                                       | Fondo semitransparente detrás de los modales (`::backdrop`)                                                                                                           |
| `chart-1` / `chart-2`     | `fill-chart-1`, `bg-chart-2`                                | **Solo series de gráficos** (panel de inicio): azul y naranja, validados con la skill `dataviz` (daltonismo y contraste ≥ 3:1) en ambos temas. Nunca para texto       |

Si hace falta un token nuevo, agrégalo en `app/globals.css` con valor claro y oscuro (contraste AA) y en esta tabla; no lo resuelvas con un color fijo en el componente. Paleta elegida: **A · "Cian de osciloscopio"** (grafito frío + cian eléctrico). Los valores están en `app/globals.css` y todos los pares de la tabla cumplen AA en ambos temas.

## Modo oscuro (botón manual)

- El tema lo controla el atributo `data-theme="light" | "dark"` en `<html>`. El variant `dark:` está redefinido con `@custom-variant` sobre ese atributo y **solo en pantalla**: al imprimir nunca se aplica el tema oscuro.
- `app/layout.tsx` incluye en `<head>` el script en línea `themeInitScript` (`lib/theme.ts`). Lee la preferencia guardada en `localStorage` (clave `theme`) o, si no hay, el tema del sistema, y aplica el atributo **antes del primer pintado** (sin parpadeo). `<html>` lleva `suppressHydrationWarning`. Patrón tomado de `node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md`.
- El botón es `components/theme-toggle.tsx` (Client Component). Cambia el atributo y guarda la preferencia. Va en la cabecera de la zona privada y de la vista pública. No dependas del tema en el render de React: los íconos se alternan solo con CSS (`dark:hidden` / `hidden dark:block`), sin estado, para evitar errores de hidratación.
- No guardes el tema en cookie ni lo leas con `cookies()`: con `cacheComponents` eso vuelve dinámico todo el layout.
- Con tokens, los componentes casi nunca necesitan `dark:`. Úsalo solo en los badges de estado.

## Badges de estado

- El mapa estado → etiqueta en español → clases vive **en un solo lugar**: `lib/order-status.ts`, y se renderiza con `components/order-status-badge.tsx`. Ninguna otra pantalla define colores o textos de estado.
- Forma base: `inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium`. El borde va en ambos modos para que el badge no cambie de tamaño.
- Patrón por color `c`: `bg-c-100 text-c-800 border-c-200 dark:bg-c-950/60 dark:text-c-300 dark:border-c-800`, escrito completo y literal para cada color.

| Grupo                 | Color     | Estados                                                                         |
| --------------------- | --------- | ------------------------------------------------------------------------------- |
| Recibido              | `slate`   | `INGRESADO`, `INGRESADO_GARANTIA`                                               |
| En proceso            | `sky`     | `EN_DIAGNOSTICO`, `EN_REPARACION`, `EVALUACION_GARANTIA`, `DERIVADO_A_SERVICIO` |
| Esperando al cliente  | `amber`   | `ESPERANDO_APROBACION`, `ESPERANDO_APROB_STA`                                   |
| En la marca           | `violet`  | `ENVIADO_A_STA`                                                                 |
| Prioridad (reingreso) | `orange`  | `REINGRESO_GARANTIA_SERV`                                                       |
| Listo para recojo     | `emerald` | `LISTO_PARA_ENTREGA`, `LISTO_ENTREGA_GARANTIA`                                  |
| Finalizado            | `zinc`    | `ENTREGADO`, `CERRADO_NOTA_CREDITO`                                             |

- El estado nunca se comunica solo por color: el badge siempre muestra su texto.
- La vista pública del cliente no muestra el código interno del estado: usa las etiquetas en lenguaje sencillo del punto 26 de `docs/prompt-1.md`, con los mismos colores.

## Impresión (comprobante en hoja A4)

- El comprobante cabe en **una sola hoja A4** vertical, sale siempre en tema claro y **nunca imprime las fotos**. Lo que no es comprobante lleva `print:hidden`; no crees clases como `.no-print`. Contenido mínimo, QR y verificación en la skill `print-receipt`.

## Tipografía, idioma y layout

- Fuente de interfaz: Geist (`font-sans`) y Geist Mono (`font-mono`, para números de orden, DNI y montos en tablas), cargadas con `next/font` en `app/layout.tsx`.
- Fuente de display (`font-display`): **Chakra Petch** (500, 600 y 700), **solo en los titulares de la vitrina**, en las **cifras protagonistas del panel de Inicio** (decisión del cliente) y en el texto del logo, cargada con `next/font/google`. Sus esquinas cortadas en ángulo hacen juego con el trazo del logo. Nunca en tablas, formularios ni en la zona privada. No declares otras fuentes.
- `<html lang="es-PE">`. Los títulos de página se definen con `metadata` usando la plantilla `"%s | CYM Servicio Técnico"`.
- **Mobile-first:** la vista pública se abre desde el celular (QR) y debe funcionar desde 360 px de ancho. La zona privada se usa en escritorio y tablet: desde `md:` las tablas, por debajo listas en tarjetas.

## Navegación de la zona privada

- **Barra lateral** (`app/(panel)/layout.tsx`): desde `md:` es fija a la izquierda (`w-64`, `sticky`), con el logo arriba y las opciones agrupadas en "Operación" y "Configuración", cada una con su ícono (`components/icons/nav-icons.tsx`). La opción actual usa `bg-accent text-accent-fg` y `aria-current="page"`.
- **Celular:** el botón ☰ de la cabecera abre la misma navegación como panel desde la izquierda (`components/panel/mobile-nav.tsx`, `<dialog>` nativo); se cierra al elegir una opción, con Esc o con un clic fuera.
- Las opciones, sus íconos y secciones salen de `lib/navigation.ts` (`getNavigation(role)`); una pantalla nueva se agrega ahí, no en el layout.
- **Ocultar la barra lateral** (desde `md:`): botón en la cabecera (`components/panel/sidebar-toggle.tsx`). Mismo patrón que el tema: alterna `data-sidebar="hidden"` en `<html>`, guarda la preferencia en `localStorage` (clave `sidebar`) y `sidebarInitScript` (`lib/sidebar.ts`) la aplica antes del primer pintado. Los estilos usan la variante `in-data-[sidebar=hidden]:` (sin estado de React). Con la barra oculta, el logo pasa a la cabecera.
- **Usuario actual** (`components/panel/user-menu.tsx`, variante `sidebar`): foto, nombre, rol, sucursal y "Cerrar sesión" (ícono con tooltip) van al pie de la barra lateral y al pie del panel del celular. Solo con la barra lateral oculta vuelve a la cabecera (`hidden md:in-data-[sidebar=hidden]:block`), para que siempre se pueda cerrar sesión.
- La cabecera superior queda para el botón del menú del celular, el de ocultar la barra lateral, el logo (cuando no está en la barra) y el botón de tema.
- **Migas de pan** (`components/ui/breadcrumbs.tsx`, niveles con `lib/breadcrumbs.ts`): toda pantalla de la zona privada menos Inicio empieza con `<Breadcrumbs items={[HOME_CRUMB, …]} />`. Desde `md:` muestran la ruta completa (Inicio › Órdenes › TRU-000123); en el celular, solo el nivel anterior (← Órdenes). El último nivel es la pantalla actual (`aria-current="page"`); "Configuración" va como texto (`SETTINGS_CRUMB`) porque no tiene página propia; "Órdenes" se llama "Mis órdenes" para el técnico (`ordersCrumb`) y conserva los filtros del listado. No se imprimen. Los enlaces "← Volver a…" se mantienen solo desde `md:` (`hidden md:inline-flex`, o envueltos en `hidden md:block` si usan `buttonClassName`): en el celular hay un único regreso, el de las migas (decisión del usuario).

## Accesibilidad

- Contraste mínimo WCAG AA (4.5:1 en texto normal) en ambos temas.
- Todo elemento interactivo tiene foco visible: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface`.
- **Campos de formulario** (`Input`, `Textarea`, `DateInput`, `Select` y los de hora del horario): como ya tienen borde, el foco no usa el anillo separado (se verían dos líneas, una gris y otra de color). En su lugar el borde se pinta del color de foco y se suma un anillo de 1 px pegado, sin separación: `focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none`. Con error, el foco sigue en rojo: `aria-invalid:focus-visible:border-danger aria-invalid:focus-visible:ring-danger`.
- Áreas táctiles de al menos 44 × 44 px (`min-h-11`) en botones y enlaces de acción.
- Cada input tiene su `<label>`. Los errores de validación van debajo del campo en `text-danger`, en español, y se enlazan con `aria-describedby`.
- Botones que solo tienen ícono llevan `aria-label` en español.

## Componentes base y estados de la interfaz

- Las piezas repetidas viven en `components/ui/` (`button.tsx`, `input.tsx`, `select.tsx`, `textarea.tsx`, `checkbox.tsx`, `card.tsx`, `dialog.tsx`, `table.tsx`). Reutilízalas en vez de repetir clases; si falta una, créala ahí.
- **Cursor:** en Tailwind 4 los botones tienen la flecha por defecto. Todo botón lleva `cursor-pointer` (ya incluido en `Button`, `buttonClassName`, `IconButton` y los botones de los componentes base) y los deshabilitados `disabled:cursor-not-allowed`. Si escribes un `<button>` propio, agrégalo.
- Variantes de botón: `primary` (`bg-accent`), `secondary` (`bg-card border-line`), `danger` (`bg-danger`), `danger-outline` (neutro en reposo y relleno `bg-danger` al pasar el cursor, para acciones como "Cerrar sesión") y `ghost`.
- **Modales:** los formularios de creación y edición se abren en un modal (`components/ui/dialog.tsx`, sobre el `<dialog>` nativo: atrapa el foco, cierra con Esc o clic en el fondo y devuelve el foco). El formulario solo se monta mientras el modal está abierto; al guardar, la Server Action llama a `refresh()` de `next/cache` y devuelve `ok`, y el cliente cierra el modal. Desactivar, reactivar y otras acciones sensibles piden confirmación con `components/panel/confirm-action-button.tsx`.
- Cada pantalla contempla los estados de carga (`loading.tsx` o `<Suspense>` con esqueletos `animate-pulse bg-muted`, obligatorios con `cacheComponents` para datos dinámicos), vacío (mensaje en español y, si aplica, la acción para crear), error (`error.tsx` con mensaje en español y botón para reintentar) y deshabilitado.
- **Listados paginados:** todo listado se pagina en el servidor con `lib/pagination.ts` (`PAGE_SIZE = 10`, `parsePageParam`, `paginate`) y `components/ui/pagination.tsx`. La página va en la URL (`?pagina=N`) y los enlaces conservan los filtros; una página inexistente muestra la última. El orden de la consulta debe ser estable (termina en `id`).
- **Acciones en tablas:** botones de solo ícono con tooltip (`components/ui/icon-button.tsx`, íconos en `components/icons/action-icons.tsx`), con `aria-label` que incluye la fila. En el celular (tarjetas), botones con texto, porque no hay cursor para el tooltip.
- **Mensajes:** una acción que sale bien (crear, editar, desactivar…) muestra un **toast** con `useToast()` de `components/ui/toast.tsx` (5 s, se puede cerrar, región `aria-live`; el `ToastProvider` está en el layout del panel y en el login). Un error se muestra con `<Alert variant="error">` (`components/ui/alert.tsx`) **dentro** del formulario y no en un toast, para que quede visible hasta corregirlo. `Alert` también tiene las variantes `success` e `info`. "Cerraste sesión correctamente." sale en un toast en el login: el cierre de sesión redirige a `/login` sin parámetros y deja una cookie de aviso de un solo uso (`lib/flash.ts`) que el navegador lee y borra. No escribas alertas sueltas con `role="alert"`.
- **Validación en el navegador:** el botón de envío queda deshabilitado mientras falte un campo obligatorio o alguno tenga error. Se usa `useFormValidation(esquema, valores, erroresDelServidor)` de `components/ui/use-form-validation.ts` con **el mismo esquema Zod** que valida la Server Action (nunca reglas duplicadas a mano). Los campos son controlados; el error de cada campo aparece al salir de él (`onBlur` → `touch`) para que la persona sepa por qué el botón está deshabilitado. En el login se permite enviar si el navegador autocompletó ambos campos (`:autofill`), porque Chrome no avisa del autocompletado hasta que la persona interactúa.
- Los formularios deshabilitan el botón de envío mientras se procesan y muestran "Guardando…" con un spinner: usa `<Button pending={isPending}>` (con `useActionState`), que agrega `components/ui/spinner.tsx` y `aria-busy`. El spinner siempre va junto a un texto, gira solo con `motion-safe:` y no reemplaza a los esqueletos: la carga de pantallas sigue con `animate-pulse`. También se usa en esperas en segundo plano ("Buscando cliente…", "Preparando fotos…", "Cargando foto…").
- **Listas desplegables:** `components/ui/select.tsx` es un `<select>` nativo con el `<select>` personalizable de CSS (`appearance: base-select`) dentro de `@supports`: donde el navegador lo soporta, la lista abierta usa los tokens (fondo `card`, borde `line`, opciones de 44 px, hover en `muted`, elegida en `accent-ink` con su check y flecha que gira); en los demás queda la lista nativa. No lo reemplaces por un menú propio ni por una librería: así funciona sin JavaScript, con el teclado, en formularios `GET` y con la rueda del sistema en el celular.
- **Sin librerías extra de UI:** nada de shadcn, Headless UI, librerías de íconos, `clsx` ni `tailwind-merge` sin autorización. Los íconos van como SVG en línea en `components/icons/`.

## Marca (logo provisional)

- No se usan los colores ni el logo original de CYM.
- **Isotipo "Señal"** (`components/brand/logo-mark.tsx`): un monitor dibujado con un solo trazo y, dentro, la línea de un osciloscopio que hace un pulso de diagnóstico y termina en un check. Cuenta el servicio: entra con una falla y sale resuelto.
  - El monitor va en `currentColor` y la señal en `accent-ink`. Al imprimir todo sale en negro (`print:stroke-current`).
  - Variante `full` desde 32 px y `compact` (pulso simplificado a un check, trazo más grueso) para 24 px o menos. El favicon es `app/icon.tsx` (PNG de 32 × 32, versión `compact` sobre un cuadrado grafito redondeado, legible con la pestaña clara u oscura) y el ícono del celular es `app/apple-icon.tsx` (PNG de 180 × 180, fondo grafito sólido porque iOS no acepta transparencia). Ambos se generan con `ImageResponse` de `next/og` desde `components/brand/app-icon-image.tsx` y usan el ícono propio si el `ADMIN_GENERAL` subió uno (HU-35). Es la única excepción a la regla de no usar `style={{}}`, ya que `ImageResponse` solo admite estilos en línea.
  - Con `animated`, el logo se dibuja al montarse (monitor → señal → base) con `animate-logo-draw`. Solo en la vitrina y solo con `motion-safe:`.
- **Marca personalizable (HU-34 y HU-35, punto 27 de `docs/prompt-1.md`):** solo el `ADMIN_GENERAL` reemplaza el logo y el ícono ("Configuración > Marca"); `DEMO` la ve en solo lectura. Solo PNG o WebP verificados por sus bytes iniciales; **SVG prohibido**. Es la única lectura que puede usar `"use cache"` (`cacheTag("brand")`). Detalle en la skill `brand-settings`.
- **El logo como sistema:** la señal es un elemento de la interfaz, no solo del logo. La línea de progreso de la vista pública de seguimiento es la misma señal: cada estado de la orden es un tramo y, al llegar a "Listo para recojo", el trazo cierra en el check. Se dibuja en `accent-ink` con el mismo grosor y las mismas uniones redondeadas. No inventes otra barra de progreso.
- El logotipo completo (`components/brand/logo.tsx`) combina el isotipo con el texto **"CyM"** y, debajo, **"COMPUTADORAS E INGENIERÍA"**, escritos como texto HTML (nunca dentro del SVG). Así el texto se puede leer, seleccionar y adaptar.

## Movimiento y animación

- **Vitrina** = vista pública de seguimiento + inicio de sesión + aviso del modo demo. Junto con el **panel de Inicio** de la zona privada (decisión del cliente), es lo único que puede tener efectos llamativos. El resto de la zona privada usa el mismo lenguaje visual, sobrio y rápido.
- **Panel de Inicio:** entrada escalonada (`animate-rise-in` con retraso por bloque), cifras que cuentan desde 0 (`components/count-up.tsx`), barras que crecen desde la base (`animate-bar-grow`, `origin-bottom`) y la línea "Señal" que se dibuja. Solo CSS nativo y JavaScript propio: Motion y GSAP siguen siendo solo de la vitrina.
- Fases 0–3: solo herramientas nativas (transiciones CSS, View Transitions de React/Next y animaciones ligadas al scroll en CSS).
- Fases 4–5: están autorizadas **Motion** (`motion`, import desde `motion/react`) y **GSAP** (`gsap` + `@gsap/react`), **solo en componentes de la vitrina**. Three.js, Lenis y otras librerías siguen requiriendo autorización.
- Toda animación respeta `prefers-reduced-motion` (con `motion-safe:` / `motion-reduce:` en Tailwind o `useReducedMotion`). Anima solo `transform` y `opacity`, nunca propiedades que fuercen el re-layout.
- Meta: Lighthouse ≥ 90 en rendimiento y accesibilidad, y ≥ 95 en buenas prácticas, en la vista pública y en el login.

## Fases de diseño (en paralelo a los 3 sprints)

Objetivo: concurso Awwwards, entrega el **7 de diciembre de 2026**. La landing page se hace en otro repositorio y está fuera de este proyecto. Cada fase debe quedar terminada y verificada antes de empezar la siguiente, y nunca se sacrifica funcionalidad del sprint por una fase de diseño.

| Fase                  | Sprint | Contenido                                                                                                                           | Criterio de salida                                                                                  |
| --------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 0. Identidad          | 1      | Paleta definitiva en tokens, fuente de display, isotipo y logotipo, favicon e ícono de app                                          | Tokens con contraste AA verificado en ambos temas; logo legible a 16 px y en monocromo              |
| 1. Sistema base       | 1      | `components/ui/`, badges de estado, botón de tema, foco y accesibilidad                                                             | Todos los componentes en claro/oscuro, con teclado y estados (hover, foco, deshabilitado, error)    |
| 2. Estructura         | 1–3    | Layouts de la zona privada y de la vitrina; cada pantalla del sprint, funcional y sin adornos                                       | La pantalla cumple sus criterios de aceptación, es responsive desde 360 px e imprime bien si aplica |
| 3. Microinteracciones | 2      | Hover y presión en botones, transiciones de cambio de estado, esqueletos de carga, confirmaciones                                   | Sin saltos de diseño; respeta `prefers-reduced-motion`                                              |
| 4. Movimiento         | 3      | Transiciones entre páginas (View Transitions), animaciones de entrada en la vitrina, línea de tiempo animada del estado de la orden | Lighthouse ≥ 90 en rendimiento en la vitrina                                                        |
| 5. Vitrina            | 3      | Momentos "hero" en el login y la vista pública (Motion/GSAP), modo demo pulido y datos demo creíbles                                | Recorrido completo con la cuenta `DEMO` sin errores; metas de Lighthouse cumplidas                  |
