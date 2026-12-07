---
name: brand-settings
description: Marca personalizable (HU-34 y HU-35, punto 27 de docs/prompt-1.md) - subida y validación del logo y el ícono, Cloudinary, caché "brand", app/icon.tsx y app/apple-icon.tsx. Úsala al trabajar en "Configuración > Marca", en components/brand/logo.tsx con logo propio o en los íconos de la app.
---

# Marca personalizable

El `ADMIN_GENERAL` puede reemplazar el logo y el ícono desde "Configuración > Marca". Ningún otro rol la ve; `DEMO` la ve en solo lectura (los botones visibles pero deshabilitados y la mutación rechazada en `services/`).

## Datos

- En el registro global de configuración (el mismo de las tarifas) se guardan `logoPublicId`, `iconPublicId` (ambos opcionales) y `showBrandName` (boolean, por defecto `true`).
- Si un `publicId` es `null`, se usa el predeterminado ("Señal").
- Cada cambio y cada restauración queda en el historial de auditoría, dentro de la misma transacción.

## Validación en el servidor (`services/`)

- Solo PNG o WebP, verificados por su contenido (bytes iniciales del archivo), no por la extensión ni por el `Content-Type` que manda el navegador.
- Logo: hasta 2 MB y mínimo 400 px de ancho.
- Ícono: cuadrado, mínimo 512 × 512 px y hasta 1 MB.
- **SVG prohibido** (puede contener scripts).

## Cloudinary

- Subida firmada desde el servidor, entrega `authenticated` y URLs firmadas generadas en el servidor, como las fotos.
- Al reemplazar o restaurar, se borra de Cloudinary el archivo anterior.

## Render

- `components/brand/logo.tsx` recibe del servidor la URL firmada (o `null`) y `showBrandName`; nunca construye URLs en el cliente.
- Con logo propio, la imagen reemplaza al isotipo y el texto "CyM · COMPUTADORAS E INGENIERÍA" aparece solo si `showBrandName` es `true`. El `alt` es "CYM Computadoras e Ingeniería".
- En el comprobante A4 el logo se imprime en escala de grises (`print:grayscale`).

## Íconos

- `app/icon.tsx` (pestaña, 32 × 32) y `app/apple-icon.tsx` (celular, 180 × 180) leen la configuración en cada petición: llaman a `await connection()` (el build no consulta la base) y a `getBrandIconOrDefault(size)`, que pide a Cloudinary el PNG del tamaño exacto (`iconPngUrl`) y lo guarda como data URL en la caché `brand`. Si Cloudinary falla, se usa "Señal" solo en esa petición (los errores no quedan en caché).
- Responden con `Cache-Control: no-cache`: el `href` del `<link rel="icon">` es fijo, así que el navegador debe revalidar para que una pestaña abierta muestre el ícono nuevo al recargar.
- El contenido de ambos PNG está en `components/brand/app-icon-image.tsx`.
- Ambos generan el PNG desde el ícono propio o, si no hay, desde "Señal" (fondo grafito sólido para iOS, que no acepta transparencia).
- `ImageResponse` solo admite estilos en línea: es la única excepción a la regla de no usar `style={{}}`.

## Caché

- Como la marca no depende del usuario, su lectura puede usar `"use cache"` con `cacheTag("brand")`.
- Los lugares que muestran el logo usan `components/brand/brand-logo.tsx` (`<BrandLogo>`): llama a `await connection()` antes de `getBrand()` y va dentro de `<Suspense>` con un esqueleto. Sin `connection()`, el prerender llenaría la caché en el build y `pnpm build` consultaría la base, lo que en el CI falla. El `<Logo>` de `components/brand/logo.tsx` queda como componente de presentación (lo usa también la vista previa).
- La Server Action que guarda o restaura llama a `updateTag("brand")` (Next 16: invalida de inmediato, para que el administrador vea su cambio al instante; `revalidateTag` solo fuera de Server Actions). Confirma la API en `node_modules/next/dist/docs/` antes de usarla.
- Con el plan gratuito de Cloudinary las URLs firmadas (`sign_url`) **no vencen**, así que la URL del logo puede guardarse en la caché `brand` sin riesgo de servir una URL vencida. Al reemplazar o restaurar el logo, `updateTag("brand")` invalida la caché y el archivo anterior se borra de Cloudinary. Si algún día se activa la autenticación por token (de pago), la URL debe vencer **después** de que caduque la caché (`cacheLife`).
