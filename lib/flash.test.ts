import { describe, expect, it } from "vitest";

import { readFlash } from "./flash";

describe("readFlash", () => {
  it("encuentra el aviso entre otras cookies", () => {
    expect(readFlash("theme=dark; cym_flash=logout; otra=1")).toBe("logout");
    expect(readFlash("cym_flash=logout")).toBe("logout");
  });

  it("ignora cookies ajenas o valores desconocidos", () => {
    expect(readFlash("")).toBeNull();
    expect(readFlash("theme=dark")).toBeNull();
    expect(readFlash("cym_flash=<script>")).toBeNull();
    expect(readFlash("x_cym_flash=logout")).toBeNull();
  });
});
