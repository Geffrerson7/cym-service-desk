import { describe, expect, it } from "vitest";

import { formatAppVersion } from "@/lib/app-version";

import packageJson from "../package.json";

describe("formatAppVersion", () => {
  it.each([
    ["1.0.0", "v1.0.0"],
    ["2.13.4", "v2.13.4"],
    ["1.1.0-beta.1", "v1.1.0-beta.1"],
  ])("%s → %s", (version, text) => {
    expect(formatAppVersion(version)).toBe(text);
  });

  it.each(["", "1.0", "v1.0.0", "uno"])("rechaza %j", (version) => {
    expect(() => formatAppVersion(version)).toThrow();
  });

  it("la versión de package.json es válida", () => {
    expect(formatAppVersion(packageJson.version)).toMatch(/^v\d+\.\d+\.\d+/);
  });
});
