import { describe, expect, it } from "vitest";

import { EVIDENCE_MAX_BYTES, validateEvidencePhotos } from "./image-validation";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const SVG = new TextEncoder().encode(
  "<svg xmlns='http://www.w3.org/2000/svg'/>",
);

describe("validateEvidencePhotos (HU-07, criterio 5)", () => {
  it("acepta de 0 a 5 fotos JPG, PNG o WebP", () => {
    expect(validateEvidencePhotos([])).toEqual({ ok: true });
    expect(validateEvidencePhotos([JPEG, JPEG, JPEG, JPEG, JPEG])).toEqual({
      ok: true,
    });
  });

  it("no acepta más de 5 fotos", () => {
    expect(validateEvidencePhotos(Array(6).fill(JPEG))).toEqual({
      ok: false,
      error: "Puedes adjuntar hasta 5 fotos.",
    });
  });

  it("decide el tipo por los bytes (SVG prohibido)", () => {
    expect(validateEvidencePhotos([JPEG, SVG])).toEqual({
      ok: false,
      error: "La foto 2 debe ser una imagen JPG, PNG o WebP.",
    });
  });

  it("cada foto pesa hasta 5 MB", () => {
    const big = new Uint8Array(EVIDENCE_MAX_BYTES + 1);
    big.set(JPEG);
    expect(validateEvidencePhotos([big])).toEqual({
      ok: false,
      error: "La foto 1 pesa más de 5 MB.",
    });
    const limit = new Uint8Array(EVIDENCE_MAX_BYTES);
    limit.set(JPEG);
    expect(validateEvidencePhotos([limit])).toEqual({ ok: true });
  });
});
