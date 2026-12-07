<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Reglas del proyecto

Módulo web de servicio técnico y garantías para **CYM Computadoras e Ingeniería** (Trujillo, Perú).
Este archivo vive en la raíz del proyecto (`cym-service-desk/`). Todas las rutas de este documento son relativas a esta carpeta.

## Documentación (fuente de verdad)
- `docs/prompt-1.md` (requisitos del MVP y "Fuera del alcance"), `docs/historias-de-usuario.md` (historias y criterios de aceptación), `docs/cuadro-de-estados.pdf` (cuadro de estados oficial), `docs/diagrama-flujo-procesos.pdf`, `docs/orden-de-servicio-fisica.pdf` (formato en papel que la orden reemplaza), `docs/propuesta-sistema.md` y `docs/transcripcion-reunion-cliente.txt` (contexto del cliente).
- Si el código y la documentación se contradicen, manda la documentación; si dos documentos se contradicen, pregunta antes de implementar. No implementes nada listado como "Fuera del alcance del MVP".
- **`docs/` es local y no se versiona** (está en `.gitignore` a propósito, porque contiene información del cliente). Nunca la quites del `.gitignore`, no subas su contenido y no copies fragmentos de la transcripción ni datos del cliente en el código, los commits ni los PR. Si `docs/` no existe en tu entorno (clon nuevo, worktree, agente en la nube), **detente y pide los documentos al usuario**; no supongas los requisitos.

## Skills (procedimientos detallados)
Este archivo tiene las reglas que aplican siempre. El detalle de cada tema vive en `.claude/skills/<nombre>/SKILL.md`. Si tu herramienta no carga skills automáticamente, lee el archivo antes de empezar la tarea correspondiente. Si una skill y este archivo se contradicen, manda este archivo.

| Skill | Léela cuando… |
| --- | --- |
| `new-feature` | Empiezas una historia de usuario o una funcionalidad nueva |
| `design-system` | Creas o modificas cualquier pantalla, componente, layout o estilo |
| `local-db` | Creas o cambias `compose.yaml`, preparas el entorno local o reinicias la base |
| `ci-workflow` | Tocas `.github/workflows/ci.yml`, falla el CI o cambias los scripts de `package.json` |
| `demo-mode` | Trabajas en el login, `DEMO_MODE`, la cuenta `DEMO` o `prisma/seed-demo.ts` |
| `print-receipt` | Trabajas en la vista de impresión de la orden |
| `brand-settings` | Trabajas en "Configuración > Marca", el logo propio o `app/icon.tsx` / `app/apple-icon.tsx` |

## Stack (no negociable)
- **Framework:** Next.js **16.4.6** (App Router) con React **19.3** y TypeScript. Es más nuevo que tus datos de entrenamiento: consulta `node_modules/next/dist/docs/` antes de usar una API. Ejemplos: el antiguo `middleware.ts` ahora es `proxy.ts`; `cacheComponents` está activado en `next.config.ts`.
- **Base de datos:** PostgreSQL en Neon (vista previa, demo y producción) y en **Docker** solo para desarrollo local. **ORM:** Prisma **7.10.1**.
- **Autenticación:** Better Auth (email y contraseña, sesiones en base de datos, caché en cookie cifrada JWE y plugin JWT).
- **Imágenes:** Cloudinary (subida firmada desde el servidor, nunca con upload presets sin firmar; entrega `authenticated` y URLs firmadas generadas en el servidor; en la base solo se guarda el `public_id`).
- **Validación:** Zod **4**. Usa la API de v4: formatos de nivel superior (`z.email()`, `z.url()`, `z.uuid()`) en vez de `z.string().email()`, y el parámetro `error` en vez de `message` (obsoleto en v4).
- **Pruebas:** Vitest. **Formato:** Prettier con `prettier-plugin-tailwindcss`. **Estilos:** Tailwind CSS **4.3**. **Deploy:** Vercel.

No reemplaces ni agregues frameworks, ORM, bases de datos, librerías de autenticación ni de pruebas sin pedir autorización explícita.

## Gestor de paquetes, comandos y pruebas
- Usa siempre **pnpm** (`pnpm install`, `pnpm add`, `pnpm dlx`, `pnpm run <script>`). No uses `npm`, `npx`, `yarn` ni `bun`. El único lockfile permitido es `pnpm-lock.yaml`.
- **Definición de terminado:** antes de dar una tarea por completa deben pasar `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (`next typegen && tsc --noEmit`), `pnpm test` y `pnpm build`, los mismos pasos del CI. Si cambias el esquema de Prisma, crea también su migración. Si alguno falla, repórtalo; no lo ocultes. Si cambias el nombre de un script, actualiza también el CI (tabla en la skill `ci-workflow`).
- **Pruebas** (Vitest, `pnpm test` = `vitest run`), junto al código que prueban. Como mínimo, pruebas unitarias de: la máquina de estados, el cálculo de liquidación, la vigencia de garantía de producto y el plazo de garantía de servicio.
  - **Unitarias** (`*.test.ts`): lógica pura de `services/` y `lib/`, sin base de datos. Son la mayoría.
  - **De integración** (`*.int.test.ts`): repositorios y transacciones contra Postgres real. Leen `TEST_DATABASE_URL` y se omiten con un aviso si no está definida. Nunca usan `DATABASE_URL` ni la base de desarrollo. Cada prueba limpia sus propios datos.
  - Las pruebas de fechas fijan el reloj (`vi.setSystemTime`) y cubren el cambio de día en `America/Lima` (por ejemplo, 23:30 en Lima ya es el día siguiente en UTC).

## Formato de código (Prettier)
- `prettier.config.mjs` usa los valores por defecto (comillas dobles, punto y coma, 80 columnas, LF) y el plugin, que **ordena las clases de Tailwind** leyendo el tema de `app/globals.css`. No ordenes clases a mano. Si el plugin manda una clase al principio de la lista, esa clase no existe en el tema: corrígela.
- Ejecuta `pnpm format` antes de terminar una tarea. `.prettierignore` excluye lo generado (`.next/`, `generated/`, `prisma/migrations/`, `pnpm-lock.yaml`), además de `docs/`, `AGENTS.md` y `CLAUDE.md` (se editan a mano; el bloque de Next.js de `AGENTS.md` debe quedar intacto).
- ESLint revisa calidad y Prettier formato; no agregues reglas de estilo a ESLint que choquen con Prettier.

## Arquitectura por capas (estricta)
Monolito modular en 3 capas, en la raíz del proyecto (sin carpeta `src/`):

1. **Interfaz (`app/` y `components/`):** Server Components, Client Components, Server Actions y rutas de API (`app/api/`). Nunca importan Prisma ni contienen lógica de negocio; validan la entrada con Zod, delegan a `services/` y renderizan.
2. **Servicios (`services/`):** reglas de negocio, permisos y orquestación. Única capa que llama a los repositorios y a servicios externos (Cloudinary).
3. **Acceso a datos (`repositories/` y `db/`):** única capa que importa el cliente de Prisma. Consultas puras a PostgreSQL, sin reglas de negocio.

`lib/` queda reservada para configuraciones base (`auth.ts`, `cloudinary.ts`), esquemas Zod compartidos y utilidades puras.

### Dónde vive cada cosa
| Pieza | Ubicación |
| --- | --- |
| Tipo `ActionResult<T>` | `lib/action-result.ts` |
| Esquemas Zod | `lib/schemas/<dominio>.ts` (`order.ts`, `customer.ts`, …), compartidos por la Server Action y el formulario |
| Fechas en `America/Lima` | `lib/dates.ts` (única puerta para calcular y formatear fechas de negocio) |
| Formato de moneda | `lib/money.ts` |
| Estados (etiquetas y clases) | `lib/order-status.ts` |
| Máquina de estados | `services/order-state-machine.ts` |
| Server Actions | `actions.ts` junto a la ruta que las usa (por ejemplo `app/(panel)/ordenes/actions.ts`) |
| Servicios y repositorios | `services/<dominio>.ts` y `repositories/<dominio>.ts`, un archivo por dominio |

### Rutas (App Router)
Las URLs van en **español** (son texto visible); las carpetas que no son URL (grupos, componentes, código) siguen en inglés.
- `app/(auth)/login` (vitrina); `app/(panel)/…` (zona privada con su layout): `ordenes`, `ordenes/[id]`, `ordenes/[id]/imprimir`, `clientes`, `configuracion` (sucursales, personal, tarifas y marca); `app/seguimiento/[token]` (consulta del cliente con enlace + DNI o RUC, vitrina); `app/api/…` (autenticadas con JWT).
- `proxy.ts` solo redirige a `/login` si no hay cookie de sesión; **no** es una barrera de seguridad. Los permisos se validan siempre en `services/`.

### Resultado de Server Actions y errores
- Devuelve siempre `ActionResult<T>`: `{ ok: true, data } | { ok: false, error: string, fieldErrors? }`, con `error` en español, listo para mostrar. `fieldErrors` (opcional) lleva un mensaje por campo para mostrarlo debajo de cada input; usa `failFromZod` para los errores de Zod. Nunca envíes al navegador mensajes internos, stack traces ni errores de Prisma.
- Los errores esperados (validación, permisos, reglas de negocio) se devuelven como `{ ok: false }` desde `services/`, sin lanzar excepciones.
- Los inesperados se capturan en la Server Action, se registran con `console.error` (nombre de la acción e `id` del usuario, **sin** DNI, teléfonos, correos, contraseñas ni tokens) y se responde "Ocurrió un error inesperado. Inténtalo de nuevo.".
- `redirect()` y `notFound()` lanzan excepciones internas de Next.js: llámalos fuera del `try/catch` o vuelve a lanzarlas.

## Base de datos y Prisma 7.10.1
- En desarrollo la base es **PostgreSQL 17 en Docker** (`compose.yaml`), nunca Neon (detalle en la skill `local-db`). **Contra Neon solo corre `pnpm prisma migrate deploy`**, en el despliegue; nunca `migrate dev`. No crees un `Dockerfile` para la app: se despliega en Vercel.
- **Despliegue en Vercel:** `vercel.json` define el `buildCommand` (`pnpm prisma generate && pnpm prisma migrate deploy && pnpm build`), porque `generated/` no se versiona y las migraciones se aplican al desplegar. El script `build` de `package.json` sigue sin tocar la base (lo usa el CI). En el proyecto de Vercel: Node.js 24 y la variable `ENABLE_EXPERIMENTAL_COREPACK=1`, para que use el pnpm de `packageManager`. Cada vista previa aplica las migraciones a su base, así que debe usar su propia rama de Neon, nunca la de producción.
- `prisma/schema.prisma` **no lleva URL de conexión**: va en `prisma.config.ts` con `env('DATABASE_URL_UNPOOLED')`, y ese archivo debe empezar con `import 'dotenv/config'` (no carga `.env` solo).
- Generador `prisma-client` con `output` en `generated/prisma` (ignorado en git). Importa desde esa ruta, nunca desde `@prisma/client`.
- Cliente **singleton** en `db/prisma.ts` con `@prisma/adapter-pg` (`new PrismaPg({ connectionString: process.env.DATABASE_URL })`, pooled). No uses `@prisma/adapter-neon`.
- Migraciones con `pnpm prisma migrate dev --name <descripcion>` y `pnpm prisma generate` tras cada cambio del esquema. Nunca edites una migración ya aplicada.
- **Seed** (`prisma/seed.ts`, idempotente): única forma de arrancar el sistema. Crea el primer `ADMIN_GENERAL` (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`), las tarifas por defecto y los tipos de equipo.

## Variables de entorno
Solo en el servidor; nunca con prefijo `NEXT_PUBLIC_` ni enviadas al navegador. Mantén `.env.example` actualizado (sin valores reales) y nunca subas `.env`.
- `DATABASE_URL` (runtime) y `DATABASE_URL_UNPOOLED` (migraciones): en Vercel, Neon con pooler y directo; en local, las dos al Postgres de Docker.
- `TEST_DATABASE_URL`: pruebas de integración (`cym_test` en local, el servicio `postgres` en el CI). Nunca apunta a Neon.
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` (solo `.env` local, para `compose.yaml`); `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`; `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`; `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.
- `DECOLECTA_API_TOKEN` (opcional): al registrar un cliente nuevo, `services/decolecta.ts` busca desde el servidor su nombre por DNI (RENIEC) o su razón social por RUC (SUNAT) con la API de Decolecta. Primero se busca el cliente en la base; la cuenta `DEMO` nunca consulta Decolecta. Sin token, el nombre se escribe a mano.
- `DEMO_MODE` (`true` solo en el despliegue de demostración), `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD`: las usan `prisma/seed-demo.ts` y el botón "Entrar como demo". Nunca llegan al navegador.

## Seguridad y autenticación (Better Auth)
- **Sesión solo en el servidor:** nunca uses `useSession()`, `authClient.getSession()` ni hooks de sesión en Client Components. Se lee con `auth.api.getSession` en Server Components, Server Actions y rutas de API.
- **Sin registro público:** no habilites `sign-up` ni crees pantallas o endpoints de registro. Solo el `ADMIN_GENERAL` crea cuentas de personal.
- **JWT minimalista (rutas de API):** plugin JWT, 15 minutos, cabecera `Authorization: Bearer`, verificado con las claves de su endpoint JWKS. El payload contiene **únicamente el `id` del usuario**: el plugin incluye por defecto más datos, así que configúralo explícitamente. Nunca incluyas rol, sucursal, nombre ni correo.
- **Validación en cada acción:** en cada Server Action y endpoint, carga el usuario desde la base por su `id` y verifica `isActive`, `role` y `branchId`. Nunca confíes en roles, IDs de sucursal ni precios enviados desde el navegador.
- **Desactivar una cuenta** revoca todas sus sesiones, para que la caché en cookie no la mantenga activa.
- **Caché:** con `cacheComponents` activado, nunca uses `"use cache"` en datos que dependan del usuario, del rol, de la sucursal ni del token público.
- **Mínima exposición:** el servidor decide pantallas y opciones según el rol y envía a los Client Components solo los datos que van a mostrar. La interfaz sí muestra el nombre, el rol y la sucursal del propio usuario.
- **Límite de intentos:** el rate limit de Better Auth **no se aplica** a las llamadas `auth.api` desde el servidor, y en Vercel la memoria no se comparte entre instancias. Por eso el inicio de sesión, la verificación del DNI o RUC en la consulta de seguimiento y aprobar o rechazar por token público limitan los intentos en `services/`, con un contador en una tabla de PostgreSQL (por IP y por correo o token, con ventana de tiempo), sin librerías nuevas. Al superar el límite: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.".
- **URLs firmadas de Cloudinary:** se generan en el servidor en cada render (`services/media.ts`), con `type: "authenticated"` y `sign_url: true`; la firma cubre la transformación, así que nadie puede pedir otra versión de la imagen. Con el plan gratuito **no vencen** (vencer exige token auth, de pago; `private_download_url` sí vence, pero Cloudinary no lo recomienda para mostrar imágenes en páginas). Por eso nunca se guardan en la base: solo el `public_id`. Las fotos de perfil (`avatarPublicId`) siguen las mismas reglas que las evidencias: JPEG, PNG o WebP verificados por bytes y hasta 2 MB.

## Roles y permisos
Enum `Role`: `ADMIN_GENERAL`, `ADMIN_SUCURSAL`, `TECNICO`, `DEMO`. El **cliente no es un usuario** ni un valor de `Role`: no tiene cuenta y solo accede por enlace o QR.
- `DEMO` (jurado y visitantes): **solo lectura**. Ve lo mismo que `ADMIN_GENERAL`, pero toda mutación (Server Action o ruta de API distinta de `GET`) se rechaza **en `services/`** con "La cuenta demo es de solo lectura." Ocultar botones no es suficiente. La interfaz muestra un aviso fijo "Modo demo · solo lectura" y deja visibles pero deshabilitados los botones de acción.
- **La demo nunca usa datos reales.** Corre en un despliegue y una rama de Neon separados (`DEMO_MODE=true`), con datos ficticios de `prisma/seed-demo.ts`. En ese modo la vista pública también es de solo lectura. La cuenta `DEMO` no existe en producción.
- **Botón "Entrar como demo":** solo aparece si `DEMO_MODE=true` (lo decide el servidor) e inicia sesión en el servidor con una Server Action. Las credenciales demo **nunca** llegan al navegador. Detalle, textos exactos y mensajes en la skill `demo-mode`.
- `ADMIN_GENERAL` (dueño): acceso total a todas las sucursales (con filtro opcional), gestión de sucursales, personal, tarifas globales y marca. Puede hacer todo lo que hace un `ADMIN_SUCURSAL` en cualquier sucursal.
- `ADMIN_SUCURSAL` (recepción / caja): solo opera y ve el detalle de las órdenes de su sucursal. En el historial global de un cliente, las órdenes de otras sucursales se muestran solo en resumen (número, sucursal, equipo, estado y fecha), sin detalle.
- `TECNICO`: pertenece a una sucursal; solo ve y actualiza las órdenes asignadas a su propio `id`. No accede a la sección de Clientes.
- En el cuadro de estados, "Administrador" es el `ADMIN_SUCURSAL` de la sucursal donde está la orden o el `ADMIN_GENERAL`.

## Reglas de negocio críticas
- **Máquina de estados:** las transiciones permitidas y el rol responsable de cada una se definen en **un solo lugar** (`services/`), según el cuadro de estados de `docs/prompt-1.md` (punto 17). Cualquier transición no listada se rechaza en el servidor. Los nombres de los estados se usan exactamente como en el cuadro (`INGRESADO`, `EN_DIAGNOSTICO`, `ESPERANDO_APROB_STA`, etc.).
- **Historial (auditoría):** todo cambio de estado, asignación de técnico, transferencia, cotización, aprobación o rechazo del cliente, resolución del STA y cobro se registra con usuario (o "cliente" en la vista pública), fecha y detalle, dentro de la misma transacción que el cambio. El historial no se edita ni se borra.
- **Número de orden:** correlativo independiente por sucursal con su prefijo (`TRU-000123`), generado de forma **atómica** con un contador por sucursal dentro de una transacción; nunca con `count() + 1`. El prefijo es de 3 letras mayúsculas y único.
- **Asignación:** solo se puede asignar un técnico **activo** de la **misma sucursal** de la orden.
- **Restricciones de personal:** un técnico solo puede desactivarse o cambiarse de sucursal si tiene **0 órdenes activas** (asignadas y no `ENTREGADO` ni `CERRADO_NOTA_CREDITO`).
- **Evidencias:** máximo 5 fotos por orden; valida en el servidor el tipo (JPEG, PNG o WebP) y el tamaño. Una vez creada la orden no se pueden eliminar ni reemplazar. El cliente nunca las ve.
- **Clientes:** son globales para toda la empresa. Se identifican con **DNI** (persona, 8 dígitos, con nombre completo) o **RUC** (empresa, 11 dígitos con dígito verificador, con razón social); decisión del cliente posterior a `docs/`. El documento (tipo y número) es único e inmutable; solo se editan WhatsApp y correo. El WhatsApp es obligatorio; el correo, opcional.
- **Transferencias:** no se permiten en órdenes `ENTREGADO` o `CERRADO_NOTA_CREDITO`, ni hacia la misma sucursal ni hacia sucursales desactivadas. La orden conserva número, estado, token e historial; se limpia el técnico asignado y se registran origen, destino, motivo, usuario y fecha.
- **Garantía de producto:** vigente si la fecha de ingreso no supera la fecha de compra más el plazo en meses. Si está vencida pasa a `EN_DIAGNOSTICO`, salvo una excepción aprobada por la marca que marca el administrador. Los trámites no extienden el plazo.
- **Garantía de servicio:** un reingreso por la misma falla dentro de los días configurados (60 por defecto) desde la entrega se vincula a la orden original, sin cobro de diagnóstico ni mano de obra; solo repuestos nuevos.
- **Tarifas:** un único registro global (diagnóstico mínimo, monto de gestión, días de garantía de servicio) que solo edita el `ADMIN_GENERAL`. **Ajuste por orden** (decisión del cliente, posterior a `docs/`): en una orden, el `ADMIN_SUCURSAL` de su sucursal o el `ADMIN_GENERAL` puede cambiar el monto de diagnóstico o de gestión **solo de esa orden** (`diagnosisFeeOverride`, `managementFeeOverride`; S/ 0 exonera), con motivo obligatorio que queda en el historial (`TARIFF_ADJUSTED`). No son tarifas por sucursal (siguen fuera del alcance).
- **Liquidación:** se calcula siempre en el servidor según la tabla del punto 24 de `docs/prompt-1.md`, con las tarifas de la orden (`resolveOrderTariffs`); nunca se acepta un monto calculado en el navegador. El trabajo de descarte lo registra el administrador de la sucursal o el general, con un precio mayor a S/ 0.

## Consulta del cliente (seguimiento)
- La ruta usa un token largo y criptográficamente aleatorio (por ejemplo `crypto.randomUUID()` o cuid2), único por orden y distinto del número de orden. Nunca uses el correlativo en la URL.
- **El enlace solo no basta** (decisión del cliente, posterior a `docs/`): antes de mostrar cualquier dato se pide el DNI o RUC del titular (`services/tracking.ts`), con límite de intentos por token y por IP. Al coincidir, el servidor pone una cookie `httpOnly` firmada con HMAC (`lib/tracking-access.ts`, secreto `BETTER_AUTH_SECRET`), limitada a la ruta de ese token y con vencimiento dentro del valor firmado (12 horas). Toda acción del cliente (como aprobar o rechazar una cotización) verifica esa cookie en el servidor. La página no se indexa y no envía `Referer`.
- Muestra solo: estado en lenguaje sencillo (punto 26 de `docs/prompt-1.md`), equipo, cotización vigente, monto a pagar y datos de la sucursal actual. Nunca muestra fotos, DNI, notas internas, historial interno ni datos del personal.
- Aprobar o rechazar una cotización solo se permite si la orden está en `ESPERANDO_APROBACION` o `ESPERANDO_APROB_STA`. La acción es idempotente (no se puede aprobar dos veces), se valida con Zod y queda en el historial.

## Dinero, fechas, idioma y TypeScript
- **Dinero:** columnas `Decimal` (`@db.Decimal(10, 2)`), nunca `Float`. Muestra montos como `S/ 1,234.50` con `Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })`.
- **Fechas:** guarda en UTC y calcula y muestra en `America/Lima` (Vercel corre en UTC). Aplica a la vigencia de garantías, al plazo de 60 días y a la fecha de la orden.
- **Nombres en el código:** archivos, variables, funciones, modelos y columnas en **inglés** (`Branch`, `branchId`, `isActive`, `ServiceOrder`). Excepción: los valores de enums de dominio (roles y estados) se mantienen como en la documentación del cliente.
- **Interfaz:** todos los textos, etiquetas, correos y mensajes de error en **español (Perú)**.
- TypeScript estricto (`strict: true`). Prohibido `any`, `@ts-ignore` y `@ts-expect-error`. `params`, `searchParams`, `cookies()` y `headers()` son asíncronos y se resuelven con `await`. Valida con Zod todos los datos de entrada antes de ejecutar lógica de negocio.

## Diseño y estilos (Tailwind CSS 4)
Resumen obligatorio. Las tablas de tokens y badges, el modo oscuro, la tipografía, la marca, la animación y las fases de diseño están completos en la skill `design-system`: léela antes de tocar cualquier pantalla o componente.
- **Solo Tailwind.** `app/globals.css` es el único CSS (tokens, variant `dark`, `@page` y base de `body`), configurado con `@theme` y el loader `@tailwindcss/turbopack`. Prohibidos `.module.css`, otros `.css`, `tailwind.config.*`, `postcss.config.*` y `style={{}}` (salvo valores realmente dinámicos y `ImageResponse`). Clases **completas y literales**, nunca concatenadas.
- **Colores solo con tokens semánticos** (`surface`, `card`, `muted`, `line`, `fg`, `fg-muted`, `accent`, `accent-hover`, `accent-fg`, `accent-ink`, `danger`, `danger-fg`, `ring`, `overlay`); nunca `bg-white`, `text-black`, `bg-zinc-*` ni colores fijos. `accent` es solo relleno; como texto, borde o línea usa `accent-ink` (nunca `text-accent` ni `border-accent`). Un token nuevo se agrega en `globals.css` con valor claro y oscuro (AA) y en la tabla de la skill.
- **Tema:** atributo `data-theme` en `<html>`, aplicado por `themeInitScript` (`lib/theme.ts`) antes del primer pintado. Nunca en cookie ni con `cookies()`. No dependas del tema en el render de React. `dark:` solo en los badges de estado; al imprimir nunca se aplica el oscuro.
- **Estados:** etiqueta y clases solo en `lib/order-status.ts`, renderizados con `components/order-status-badge.tsx`; ninguna otra pantalla define colores o textos de estado. Siempre con texto, nunca solo color. La vista pública usa las etiquetas sencillas del punto 26.
- **Tipografía y layout:** Geist (`font-sans`) y Geist Mono (`font-mono`); Chakra Petch (`font-display`) solo en titulares de la vitrina, en las cifras protagonistas del panel de Inicio y en el logo. No declares otras fuentes. `<html lang="es-PE">` y títulos con la plantilla `"%s | CYM Servicio Técnico"`. Vista pública mobile-first desde 360 px; zona privada con tablas desde `md:` y tarjetas por debajo.
- **Accesibilidad:** contraste AA en ambos temas; foco visible en todo elemento interactivo (`focus-visible:ring-2 focus-visible:ring-ring`, clases completas en la skill); áreas táctiles `min-h-11`; cada input con `<label>`; errores debajo del campo en `text-danger` con `aria-describedby`; `aria-label` en botones de solo ícono.
- **Componentes:** reutiliza `components/ui/` (botón `primary`, `secondary`, `danger`, `danger-outline`, `ghost`); si falta una pieza, créala ahí. Los formularios de creación y edición van en **modales** (`components/ui/dialog.tsx`) y las acciones sensibles piden confirmación (`ConfirmActionButton`). Los listados se paginan en el servidor (`?pagina=N`, 10 por página, `components/ui/pagination.tsx`) y en tablas las acciones son íconos con tooltip (`IconButton`). Las acciones exitosas muestran un toast (`useToast`) y los errores un `<Alert>` dentro del formulario; detalle en la skill. Cada pantalla tiene estados de carga (esqueletos con `<Suspense>` o `loading.tsx`), vacío, error (`error.tsx` con reintentar) y deshabilitado; el envío muestra "Guardando…" y el botón queda deshabilitado mientras falte un campo o haya un error (`useFormValidation` con el mismo esquema Zod del servidor). Sin shadcn, Headless UI, librerías de íconos, `clsx` ni `tailwind-merge`; íconos SVG en `components/icons/`.
- **Impresión:** el comprobante cabe en **una sola hoja A4**, sale en tema claro y **nunca imprime las fotos**. Lo que no es comprobante lleva `print:hidden`; no crees clases como `.no-print`. Detalle en la skill `print-receipt`.
- **Marca:** no se usan los colores ni el logo original de CYM. Isotipo "Señal" (`components/brand/logo-mark.tsx`) y logotipo con el texto en HTML, nunca dentro del SVG. La línea de progreso de la vista pública es la misma señal: no inventes otra barra. La marca personalizable (solo `ADMIN_GENERAL`; PNG o WebP verificados por bytes, **SVG prohibido**; única lectura con `"use cache"`) está en la skill `brand-settings`.
- **Animación:** efectos llamativos solo en la vitrina (seguimiento, login y aviso demo) y en el panel de Inicio de la zona privada (decisión del cliente posterior a `docs/`), allí solo con CSS nativo y JavaScript propio. Fases 0–3 solo herramientas nativas; en fases 4–5, Motion y GSAP solo en la vitrina; cualquier otra librería requiere autorización. Respeta `prefers-reduced-motion` y anima solo `transform` y `opacity`. Meta: Lighthouse ≥ 90 en rendimiento y accesibilidad y ≥ 95 en buenas prácticas en la vitrina.
- **Fases de diseño:** objetivo Awwwards, entrega el **7 de diciembre de 2026** (la landing está en otro repositorio). Cada fase se termina y verifica antes de la siguiente, y nunca se sacrifica funcionalidad del sprint por diseño. Tabla de fases en la skill `design-system`.

## Integración continua (GitHub Actions)
- Un único workflow, `.github/workflows/ci.yml` (job `verify`), que ejecuta exactamente la **definición de terminado**. No despliega: Vercel despliega desde Git.
- Sin secretos reales: no se conecta a Neon, Cloudinary ni Better Auth de verdad. Acciones fijadas por SHA completo. `pnpm build` no debe acceder a la base ni a servicios externos.
- Si el CI falla, se corrige la causa: nada de `continue-on-error`, `skip` ni `--no-verify` sin avisar al usuario. Detalle en la skill `ci-workflow`.

## Git
- `main` está protegida: solo se fusiona por PR con el check `CI / verify` en verde.
- Ramas con prefijo de tipo y descripción corta en inglés con guiones: `feat/service-order-intake`, `fix/...`, `docs/...`, `chore/...`, `ci/...`.
- Commits pequeños en español, en modo imperativo y con prefijo de tipo: `feat: registrar orden de servicio`, `fix: ...`, `docs: ...`, `chore: ...`, `ci: ...`, `test: ...`.
- El PR describe qué cambia, qué historia de usuario (HU-xx) cubre y cómo se verificó.
- El desarrollo es en Windows y el CI en Linux: respeta mayúsculas y minúsculas exactas en las rutas de importación.
- No hagas commit ni push sin que el usuario lo pida.
