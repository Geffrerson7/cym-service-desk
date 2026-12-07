# CYM Servicio Técnico

Módulo web de **servicio técnico y garantías** para un taller de reparación de
computadoras con varias sucursales (CYM Computadoras e Ingeniería, Trujillo,
Perú). Reemplaza la orden de servicio en papel: registra cada equipo que
ingresa, sigue su reparación o su trámite de garantía con la marca, cotiza,
calcula lo que se cobra y le da al cliente un enlace para consultar el estado
de su equipo y aprobar la cotización desde el celular.

> **Demo:** <https://cym-service-desk.vercel.app/>
>
> En el inicio de sesión, pulsa **"Entrar como demo"**. Abre una cuenta de
> **solo lectura** con datos ficticios (3 sucursales y órdenes en todos los
> estados), sin escribir credenciales.

## Contenido

- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
- [Arquitectura](#arquitectura)
- [¿Por qué no hay una API REST en `app/api`?](#por-qué-no-hay-una-api-rest-en-appapi)
- [Seguridad](#seguridad)
- [Reglas de negocio](#reglas-de-negocio)
- [Instalación local](#instalación-local)
- [Scripts](#scripts)
- [Pruebas e integración continua](#pruebas-e-integración-continua)
- [Despliegue](#despliegue)
- [Versiones](#versiones)
- [Estructura del proyecto](#estructura-del-proyecto)

## Funcionalidades

Se construyó por historias de usuario (HU-01 a HU-38) en tres sprints.

| Área                     | Qué permite                                                                                                                                                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Acceso y personal**    | Inicio de sesión con roles (administrador general, administrador de sucursal y técnico), sin registro público. Sucursales, cuentas del personal, fotos de perfil y desactivación con revocación de sesiones.                                    |
| **Órdenes de servicio**  | Registro con número correlativo por sucursal (`TRU-000123`), cliente por DNI o RUC, equipo, accesorios, estado físico y hasta 5 fotos de evidencia. Comprobante A4 con QR, imprimible o como PDF.                                               |
| **Flujo de trabajo**     | Máquina de estados oficial (14 estados), asignación de técnico, notas, transferencia entre sucursales e historial de auditoría que no se edita.                                                                                                 |
| **Borradores**           | El formulario de orden nueva o de reingreso se puede guardar a medias (sin fotos) y continuar desde la pestaña "Borradores" de Órdenes. Lo ven los administradores de la sucursal; vence a los 7 días sin cambios y no consume número de orden. |
| **Garantías**            | Vigencia de la garantía de producto, clasificación del técnico, envío al servicio técnico autorizado de la marca y su respuesta (garantía aprobada, falla de usuario, cotización externa o nota de crédito).                                    |
| **Cotizaciones**         | Servicios y repuestos con varias opciones (una recomendada). El cliente elige y aprueba o rechaza desde su consulta. Cotización imprimible o en PDF.                                                                                            |
| **Cobro**                | Liquidación calculada en el servidor según cómo terminó la orden, trabajo de descarte, ajuste de tarifas por orden con motivo, reingreso por garantía de servicio y registro de la entrega con su método de pago.                               |
| **Consulta del cliente** | Enlace o QR por orden, protegido con el DNI o RUC del titular. Estado en lenguaje sencillo, cotización y monto a pagar.                                                                                                                         |
| **Paneles de Inicio**    | Uno por rol: órdenes por estado, acciones pendientes, órdenes estancadas, lo cobrado (hoy, semana y mes) y tendencias de 8 semanas.                                                                                                             |
| **Marca**                | El administrador general cambia el logo y el ícono de la pestaña y del celular, con vista previa.                                                                                                                                               |
| **Modo demo**            | Despliegue aparte con datos ficticios y una cuenta `DEMO` de solo lectura.                                                                                                                                                                      |

## Stack

| Pieza              | Elección                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------- |
| Framework          | **Next.js 16.4.6** (App Router, `cacheComponents`), **React 19.3**, **TypeScript** estricto   |
| Base de datos      | **PostgreSQL**: Neon en Vercel y Docker (Postgres 17) en desarrollo                           |
| ORM                | **Prisma 7.10.1** con `@prisma/adapter-pg`                                                    |
| Autenticación      | **Better Auth**: correo y contraseña, sesiones en base de datos, caché en cookie y plugin JWT |
| Validación         | **Zod 4**: los mismos esquemas en el servidor y en los formularios                            |
| Imágenes           | **Cloudinary**: subida firmada y entrega `authenticated` con URLs firmadas                    |
| Estilos            | **Tailwind CSS 4.3**, tema claro y oscuro con tokens semánticos                               |
| Pruebas            | **Vitest** (unitarias y de integración contra Postgres real)                                  |
| Calidad            | ESLint, Prettier (con el plugin de Tailwind) y GitHub Actions                                 |
| Despliegue         | **Vercel**                                                                                    |
| Gestor de paquetes | **pnpm 12**, Node.js 24                                                                       |

## Arquitectura

Es un monolito modular en **tres capas**. Cada capa solo conoce a la de abajo.

```text
 Navegador
    │  HTML en streaming (Server Components) y POST de formularios (Server Actions)
    ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ 1. Interfaz        app/ · components/                                    │
│    Server Components leen datos; Server Actions validan con Zod y        │
│    delegan. Nunca importan Prisma ni tienen reglas de negocio.           │
├──────────────────────────────────────────────────────────────────────────┤
│ 2. Servicios       services/                                             │
│    Reglas de negocio, permisos por rol y sucursal, máquina de estados,   │
│    liquidación y auditoría. Devuelven ActionResult<T>.                   │
├──────────────────────────────────────────────────────────────────────────┤
│ 3. Datos           repositories/ · db/                                   │
│    Única capa que importa Prisma. Consultas y transacciones puras.       │
└──────────────────────────────────────────────────────────────────────────┘
    │
    ▼
 PostgreSQL
```

- **Server Components** (`page.tsx`, `layout.tsx`) cargan al usuario y llaman a
  `services/` para leer. Envían a los Client Components solo los datos que van
  a mostrar.
- **Server Actions** (`actions.ts` junto a cada ruta) reciben el formulario,
  validan con Zod, llaman al servicio y devuelven
  `{ ok: true, data } | { ok: false, error, fieldErrors? }` con mensajes en
  español.
- **`lib/`** tiene utilidades puras compartidas: fechas en `America/Lima`,
  dinero en céntimos, esquemas Zod y estados.

## ¿Por qué no hay una API REST en `app/api`?

Fue una decisión de diseño. El acceso a la base **sí pasa por endpoints HTTP
de Next.js**, pero no por Route Handlers REST escritos a mano.

### Cómo llegan las peticiones a la base

| Petición                                        | Mecanismo de Next.js                                                | Camino                                       |
| ----------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------- |
| Mostrar una pantalla (lecturas)                 | **Server Component**, que se ejecuta en el servidor                 | `page.tsx` → `services/` → `repositories/`   |
| Guardar un formulario o una acción (escrituras) | **Server Action**: un endpoint `POST` que genera Next.js            | `actions.ts` → `services/` → `repositories/` |
| Iniciar o cerrar sesión, JWT y JWKS             | **Route Handler** `app/api/auth/[...all]/route.ts`                  | Better Auth                                  |
| Ícono de la pestaña y del celular               | **Route Handlers** especiales `app/icon.tsx` y `app/apple-icon.tsx` | `services/brand.ts`                          |

### Por qué agregar Route Handlers REST empeoraría la app

Lo explica la propia documentación de Next.js 16 que trae el proyecto
(`node_modules/next/dist/docs/`):

1. **Más lento.** La guía _Backend for Frontend_ dice que los Server
   Components deben leer los datos **directamente desde su origen, no a través
   de Route Handlers**. Llamar a un Route Handler desde el servidor agrega un
   viaje HTTP extra, y en el build ni siquiera hay servidor para atender esa
   petición. Pasar por una API propia duplicaría el trabajo de cada pantalla:
   serializar, enviar, recibir y volver a deserializar.
2. **Más superficie de ataque, sin nadie que la use.** La misma guía dice que
   los Route Handlers son **endpoints públicos que cualquier cliente puede
   llamar**. Las Server Actions también son `POST` alcanzables, pero Next.js
   les agrega protecciones que una API a mano tendría que reimplementar:
   - IDs **cifrados y no deterministas** que cambian en cada build;
   - eliminación de las acciones que no se usan;
   - comparación del encabezado `Origin` con `Host` contra CSRF.

   Hoy ningún consumidor externo (app móvil, integración) necesita una API
   pública.

3. **Más riesgo con la sesión.** Las reglas del proyecto exigen leer la sesión
   **solo en el servidor**. Si la interfaz consumiera una API REST desde el
   navegador, habría que manejar tokens en el cliente.
4. **Reglas duplicadas.** Una API en paralelo obliga a mantener otro contrato
   (formatos, errores, versiones) que puede desalinearse de las pantallas. Hoy
   la validación (Zod), los permisos y las reglas viven en un solo lugar
   (`services/`), y el tipado va de punta a punta sin generar código.
5. **Peor experiencia.** Con Server Components y `<Suspense>`, cada pantalla
   llega en streaming con su estructura prerenderizada (Partial Prerendering).
   Con `fetch` desde el navegador habría cascadas de peticiones y más
   JavaScript en el cliente.

Las Server Actions se tratan como lo que son, **entradas HTTP no confiables**,
tal como pide la guía _Data Security_. Cada una vuelve a cargar al usuario
desde la base, verifica su rol, su sucursal y si está activo, y valida la
entrada con Zod antes de ejecutar nada.

### Preparada para una API si hace falta

Si mañana existe un consumidor externo, la arquitectura ya lo contempla:

- el plugin **JWT de Better Auth** está configurado: el token dura 15 minutos y
  solo lleva el `id` del usuario, verificable con el endpoint JWKS;
- un Route Handler en `app/api/v1/…` solo tendría que verificar el JWT, validar
  con Zod y llamar a los **mismos servicios** que ya usan las pantallas, sin
  duplicar reglas.

## Seguridad

- **Permisos en el servidor.** Cada acción carga al usuario por su `id` y
  verifica `isActive`, `role` y `branchId` en `services/`. Ocultar un botón
  nunca es la protección. `proxy.ts` solo redirige a `/login`; no es una
  barrera de seguridad.
- **Sin registro público.** Solo el administrador general crea cuentas.
  Desactivar una cuenta revoca todas sus sesiones.
- **Límite de intentos** en el inicio de sesión, en la consulta pública y en
  la respuesta a cotizaciones. El contador vive en una tabla de PostgreSQL,
  porque en Vercel la memoria no se comparte entre instancias.
- **Consulta del cliente.** Cada orden tiene un token aleatorio de 256 bits,
  distinto del número de orden. Antes de mostrar datos se pide el DNI o RUC
  del titular; al coincidir, el servidor pone una cookie `httpOnly` firmada
  con HMAC, limitada a ese enlace y con vencimiento de 12 horas. La página no
  se indexa ni envía `Referer`.
- **Imágenes privadas.** Se suben a Cloudinary con firma desde el servidor y
  se entregan como `authenticated`, con URLs firmadas generadas en cada render.
  En la base solo se guarda el `public_id`. El tipo se verifica por los bytes
  del archivo; SVG está prohibido.
- **Cuenta `DEMO` de solo lectura.** Toda mutación se rechaza en `services/`
  con "La cuenta demo es de solo lectura.". Sus credenciales nunca llegan al
  navegador: el botón "Entrar como demo" inicia sesión desde una Server Action.
- **Variables solo del servidor.** Ninguna usa el prefijo `NEXT_PUBLIC_`.

## Reglas de negocio

- **Máquina de estados** (`services/order-state-machine.ts`): las transiciones
  permitidas y el rol responsable de cada una se definen en un solo lugar.
  Cualquier transición no listada se rechaza.
- **Auditoría:** cada cambio de estado, asignación, transferencia, cotización,
  respuesta del cliente, resolución de la marca y cobro queda en el historial,
  **en la misma transacción** que el cambio.
- **Número de orden atómico:** contador por sucursal incrementado dentro de una
  transacción, nunca con `count() + 1`.
- **Dinero:** columnas `Decimal(10, 2)` y cálculos en céntimos enteros. La
  liquidación (`services/settlement.ts`) se calcula siempre en el servidor y
  nunca acepta un monto del navegador. Al entregar se cobra el total exacto;
  si cambió mientras el formulario estaba abierto, la entrega se rechaza.
- **Fechas:** se guardan en UTC y se calculan y muestran en `America/Lima`
  (`lib/dates.ts`). Las pruebas fijan el reloj y cubren el cambio de día (las
  23:30 en Lima ya son el día siguiente en UTC).

## Instalación local

**Requisitos:** Node.js 24, pnpm 12 y Docker.

```bash
git clone https://github.com/Geffrerson7/cym-service-desk.git
cd cym-service-desk
pnpm install

# 1. Variables de entorno: copia el ejemplo y completa los valores
#    (POSTGRES_PASSWORD, BETTER_AUTH_SECRET, SEED_ADMIN_*, …)
cp .env.example .env

# 2. PostgreSQL 17 en Docker (crea también la base cym_test para las pruebas)
docker compose up -d

# 3. Cliente de Prisma, migraciones y datos iniciales
pnpm prisma generate
pnpm prisma migrate dev
pnpm prisma db seed     # primer administrador general, tarifas y tipos de equipo

# 4. Servidor de desarrollo
pnpm dev                # http://localhost:3000
```

- **Fotos y logo:** necesitan las variables de Cloudinary. Sin ellas, la app
  funciona sin subir imágenes.
- **Nombres por DNI o RUC:** `DECOLECTA_API_TOKEN` es opcional; sin token, el
  nombre del cliente se escribe a mano.
- **Probar la demo en local:** con `DEMO_MODE=true` en `.env` y una base vacía,
  `pnpm seed:demo` carga los datos ficticios y la cuenta `DEMO`.
- **Empezar de cero:** `docker compose down -v` borra la base local; luego
  repite los pasos 2 a 4.

## Scripts

| Comando             | Qué hace                                                                |
| ------------------- | ----------------------------------------------------------------------- |
| `pnpm dev`          | Servidor de desarrollo                                                  |
| `pnpm build`        | Build de producción (no accede a la base)                               |
| `pnpm start`        | Sirve el build                                                          |
| `pnpm lint`         | ESLint                                                                  |
| `pnpm format`       | Formatea con Prettier (ordena las clases de Tailwind)                   |
| `pnpm format:check` | Revisa el formato sin cambiar archivos                                  |
| `pnpm typecheck`    | `next typegen` y `tsc --noEmit`                                         |
| `pnpm test`         | Pruebas con Vitest                                                      |
| `pnpm seed:demo`    | Datos ficticios y cuenta `DEMO` (solo con `DEMO_MODE=true` y base demo) |

## Pruebas e integración continua

- **Unitarias** (`*.test.ts`, la mayoría): lógica pura de `services/` y `lib/`
  sin base de datos. Cubren la máquina de estados, la liquidación, la vigencia
  de garantías, los plazos, los permisos por rol (incluida la cuenta `DEMO`) y
  los datos de la demo.
- **De integración** (`*.int.test.ts`): repositorios y transacciones contra
  PostgreSQL real, con `TEST_DATABASE_URL` (la base `cym_test`). Si la variable
  no está definida, se omiten con un aviso. Nunca usan la base de desarrollo.
- **CI** (`.github/workflows/ci.yml`, job `verify`): en cada PR instala con el
  lockfile, genera el cliente de Prisma, aplica las migraciones en un Postgres
  de servicio y comprueba que el esquema coincida con las migraciones. Después
  corre `format:check`, `lint`, `typecheck`, `test` y `build`. Las acciones
  están fijadas por SHA y no usa secretos reales. `main` está protegida: solo
  se fusiona por PR con el check en verde.

## Despliegue

Vercel despliega desde Git. El build usa `vercel.json`:

```text
pnpm prisma generate && pnpm prisma migrate deploy && pnpm build
```

- **Migraciones:** contra Neon solo corre `prisma migrate deploy`, durante el
  despliegue.
- **Proyecto de Vercel:** Node.js 24, `ENABLE_EXPERIMENTAL_COREPACK=1` (para
  usar el pnpm de `packageManager`) y las variables de `.env.example`.
- **Producción y demo** son proyectos separados de Vercel y de Neon. La demo
  tiene `DEMO_MODE=true` y sus datos se cargan con `pnpm seed:demo`, que se
  niega a escribir en una base con datos que no son demo.

## Versiones

La versión actual es **1.0.0**. La única fuente es `"version"` en
`package.json`, y la app la muestra al pie de la barra lateral (y del panel del
celular) y en el inicio de sesión.

Para publicar una versión nueva, se sube el número según lo que cambió
([versionado semántico](https://semver.org/lang/es/)): `1.1.0` si agrega
funcionalidades y `1.0.1` si corrige errores. Luego se crea la etiqueta de git
`v1.1.0` y, si se quiere, un Release en GitHub con las novedades.

## Estructura del proyecto

```text
app/
  (auth)/login/           inicio de sesión y botón "Entrar como demo"
  (panel)/                zona privada: Inicio, órdenes, clientes, técnicos y configuración
  seguimiento/[token]/    consulta pública del cliente
  api/auth/[...all]/      Better Auth (único Route Handler de la app)
  icon.tsx, apple-icon.tsx
components/               componentes de interfaz (ui/, brand/, panel/, quote/, icons/)
services/                 reglas de negocio y permisos
repositories/             consultas a PostgreSQL con Prisma
db/                       cliente de Prisma (singleton)
lib/                      configuración base, esquemas Zod y utilidades puras
prisma/                   esquema, migraciones y seeds (normal y demo)
proxy.ts                  redirección a /login sin cookie de sesión
```

## Autor

Gefferson Casasola.
