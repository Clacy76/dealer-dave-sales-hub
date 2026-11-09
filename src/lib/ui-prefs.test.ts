import { describe, it, expect } from "vitest";
import { resolvePalette, resolveDark, sanitize, dirOf } from "./ui-prefs";
describe("ui prefs", () => {
  it("user palette overrides dealership branding", () => expect(resolvePalette("racing", "forest")).toBe("racing"));
  it("dealership branding applies when user has none", () => expect(resolvePalette(undefined, "forest")).toBe("forest"));
  it("unknown dealership palette falls back to DealerIQ", () => expect(resolvePalette(undefined, "#ff0000")).toBe("dealeriq"));
  it("system mode follows the device", () => { expect(resolveDark("system", true)).toBe(true); expect(resolveDark(undefined, false)).toBe(false); expect(resolveDark("light", true)).toBe(false); });
  it("bad stored values are dropped", () => expect(sanitize({ theme: "neon", palette: "x", lang: "klingon" })).toEqual({}));
  it("Arabic and Urdu are right-to-left", () => { expect(dirOf("ar")).toBe("rtl"); expect(dirOf("ur")).toBe("rtl"); expect(dirOf("es")).toBe("ltr"); });
});
