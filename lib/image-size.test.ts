import { describe, expect, it } from "vitest";

import {
  ICON_MAX_BYTES,
  ICON_REQUIREMENTS,
  LOGO_MAX_BYTES,
  LOGO_REQUIREMENTS,
  readImageSize,
  validateIconImage,
  validateLogoImage,
} from "@/lib/image-validation";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function ascii(text: string): number[] {
  return [...text].map((char) => char.charCodeAt(0));
}

function uint32BE(value: number): number[] {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ];
}

function uint24LE(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff];
}

/** Cabecera mínima de un PNG con su bloque IHDR. */
function png(width: number, height: number): Uint8Array {
  return new Uint8Array([
    ...PNG_SIGNATURE,
    ...uint32BE(13),
    ...ascii("IHDR"),
    ...uint32BE(width),
    ...uint32BE(height),
    8,
    6,
    0,
    0,
    0,
  ]);
}

function riff(chunk: string, body: number[]): Uint8Array {
  const bytes = [
    ...ascii("RIFF"),
    0,
    0,
    0,
    0,
    ...ascii("WEBP"),
    ...ascii(chunk),
    ...uint24LE(body.length),
    0,
    ...body,
  ];
  while (bytes.length < 32) bytes.push(0);
  return new Uint8Array(bytes);
}

/** WebP extendido (VP8X): lienzo de ancho - 1 y alto - 1 en 24 bits. */
function webpExtended(width: number, height: number): Uint8Array {
  return riff("VP8X", [
    0x10,
    0,
    0,
    0,
    ...uint24LE(width - 1),
    ...uint24LE(height - 1),
  ]);
}

/** WebP con pérdida (VP8): código de inicio y 14 bits por lado. */
function webpLossy(width: number, height: number): Uint8Array {
  return riff("VP8 ", [
    0,
    0,
    0,
    0x9d,
    0x01,
    0x2a,
    width & 0xff,
    (width >>> 8) & 0x3f,
    height & 0xff,
    (height >>> 8) & 0x3f,
  ]);
}

/** WebP sin pérdida (VP8L): firma 0x2F y 14 bits por lado (menos 1). */
function webpLossless(width: number, height: number): Uint8Array {
  const packed = (width - 1) | ((height - 1) << 14);
  return riff("VP8L", [
    0x2f,
    packed & 0xff,
    (packed >>> 8) & 0xff,
    (packed >>> 16) & 0xff,
    (packed >>> 24) & 0xff,
  ]);
}

describe("readImageSize (dimensiones leídas de la cabecera)", () => {
  it.each([
    ["PNG", png(1200, 300), { width: 1200, height: 300 }],
    ["WebP VP8X", webpExtended(640, 480), { width: 640, height: 480 }],
    ["WebP VP8", webpLossy(800, 200), { width: 800, height: 200 }],
    ["WebP VP8L", webpLossless(1000, 16383), { width: 1000, height: 16383 }],
  ] as const)("lee %s", (_name, bytes, size) => {
    expect(readImageSize(bytes)).toEqual(size);
  });

  it("devuelve null si la cabecera está incompleta o dañada", () => {
    expect(readImageSize(png(500, 100).subarray(0, 20))).toBeNull();
    const broken = webpLossy(500, 100);
    broken[23] = 0;
    expect(readImageSize(broken)).toBeNull();
  });

  it("devuelve null con formatos que no son PNG ni WebP", () => {
    const jpeg = new Uint8Array(32);
    jpeg.set([0xff, 0xd8, 0xff]);
    expect(readImageSize(jpeg)).toBeNull();
  });
});

describe("validateLogoImage (HU-34, criterio 1)", () => {
  it("acepta PNG y WebP de al menos 400 px de ancho", () => {
    expect(validateLogoImage(png(400, 100))).toEqual({
      ok: true,
      size: { width: 400, height: 100 },
    });
    expect(validateLogoImage(webpLossless(1600, 400)).ok).toBe(true);
  });

  it("rechaza un logo de menos de 400 px de ancho", () => {
    expect(validateLogoImage(png(399, 399))).toEqual({
      ok: false,
      error: `El logo mide 399 px de ancho. Usa una imagen ${LOGO_REQUIREMENTS}`,
    });
  });

  it("rechaza un logo de más de 2 MB", () => {
    const big = new Uint8Array(LOGO_MAX_BYTES + 1);
    big.set(png(800, 200));
    expect(validateLogoImage(big)).toEqual({
      ok: false,
      error: `El logo pesa más de 2 MB. Usa una imagen ${LOGO_REQUIREMENTS}`,
    });
  });

  it.each([
    [
      "SVG",
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">'),
    ],
    ["JPEG", new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])],
  ])("rechaza %s indicando el formato permitido", (_name, bytes) => {
    expect(validateLogoImage(bytes)).toEqual({
      ok: false,
      error: `El logo debe ser una imagen ${LOGO_REQUIREMENTS}`,
    });
  });

  it("rechaza un PNG sin cabecera legible", () => {
    const result = validateLogoImage(png(800, 200).subarray(0, 16));
    expect(result.ok).toBe(false);
  });
});

describe("validateIconImage (HU-35, criterio 1)", () => {
  it("acepta PNG y WebP cuadrados de al menos 512 × 512 px", () => {
    expect(validateIconImage(png(512, 512))).toEqual({
      ok: true,
      size: { width: 512, height: 512 },
    });
    expect(validateIconImage(webpExtended(1024, 1024)).ok).toBe(true);
  });

  it("rechaza un ícono que no es cuadrado", () => {
    expect(validateIconImage(png(600, 512))).toEqual({
      ok: false,
      error: `El ícono mide 600 × 512 px y no es cuadrado. Usa una imagen ${ICON_REQUIREMENTS}`,
    });
  });

  it("rechaza un ícono de menos de 512 px", () => {
    expect(validateIconImage(png(511, 511))).toEqual({
      ok: false,
      error: `El ícono mide 511 × 511 px. Usa una imagen ${ICON_REQUIREMENTS}`,
    });
  });

  it("rechaza un ícono de más de 1 MB", () => {
    const big = new Uint8Array(ICON_MAX_BYTES + 1);
    big.set(png(512, 512));
    expect(validateIconImage(big)).toEqual({
      ok: false,
      error: `El ícono pesa más de 1 MB. Usa una imagen ${ICON_REQUIREMENTS}`,
    });
  });

  it("rechaza SVG indicando el formato permitido", () => {
    const svg = new TextEncoder().encode("<svg></svg>");
    expect(validateIconImage(svg)).toEqual({
      ok: false,
      error: `El ícono debe ser una imagen ${ICON_REQUIREMENTS}`,
    });
  });
});
