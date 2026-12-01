import { describe, expect, it } from "vitest";

import {
  AVATAR_MAX_BYTES,
  detectImageType,
  validateAvatarImage,
} from "@/lib/image-validation";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
]);
const SVG = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg">',
);
const GIF = new TextEncoder().encode("GIF89a......");

describe("detectImageType (por los bytes iniciales, no por la extensión)", () => {
  it.each([
    ["JPEG", JPEG, "jpeg"],
    ["PNG", PNG, "png"],
    ["WebP", WEBP, "webp"],
  ] as const)("reconoce %s", (_name, bytes, type) => {
    expect(detectImageType(bytes)).toBe(type);
  });

  it.each([
    ["SVG (puede contener scripts)", SVG],
    ["GIF", GIF],
    ["archivo vacío", new Uint8Array()],
  ])("rechaza %s", (_name, bytes) => {
    expect(detectImageType(bytes)).toBeNull();
  });

  it("un RIFF que no es WebP (por ejemplo, un WAV) no pasa", () => {
    const wav = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45,
    ]);
    expect(detectImageType(wav)).toBeNull();
  });
});

describe("validateAvatarImage", () => {
  it("acepta una imagen válida y dentro del tamaño", () => {
    expect(validateAvatarImage(PNG)).toEqual({ ok: true, type: "png" });
  });

  it("rechaza archivos de más de 2 MB", () => {
    const big = new Uint8Array(AVATAR_MAX_BYTES + 1);
    big.set(JPEG);
    expect(validateAvatarImage(big)).toEqual({
      ok: false,
      error: "La foto no puede pesar más de 2 MB.",
    });
  });

  it("rechaza formatos no permitidos con un mensaje claro", () => {
    expect(validateAvatarImage(SVG)).toEqual({
      ok: false,
      error: "La foto debe ser una imagen JPG, PNG o WebP.",
    });
  });
});
