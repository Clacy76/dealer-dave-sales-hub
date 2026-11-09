import { describe, expect, it } from "vitest";
import { hexToOklch, paletteVars } from "./palette-color";
import { PALETTES, paletteOverrides, sanitize } from "./ui-prefs";

describe("palette colors", () => {
  it("converts pure red to the expected hue", () => expect(Math.round(hexToOklch("#ff0000").h)).toBe(29));
  it("includes all 32 football team color sets", () => expect(PALETTES.filter((p) => p.id.startsWith("nfl-")).length).toBe(32));
  it("custom colors drive brand and highlight hues", () => {
    const v = paletteOverrides("custom", { main: "#ff0000", second: "#0000ff" });
    expect(v["--brand-h"]).toBe("29"); expect(v["--acc-h"]).toBe("264");
  });
  it("caps chroma so text stays readable", () => expect(Number(paletteVars("#00ff00", "#00ff00")["--brand-c"])).toBeLessThanOrEqual(0.2));
  it("keeps valid custom colors and rejects bad ones", () => {
    expect(sanitize({ palette: "custom", custom: { main: "#112233", second: "#445566" } }).palette).toBe("custom");
    expect(sanitize({ palette: "custom", custom: { main: "red", second: "#445566" } }).palette).toBeUndefined();
  });
});
