import { describe, it, expect } from "vitest";
import { translate, coverage, navLabel } from "./messages";
describe("app UI translations", () => {
  it("translates a status", () => expect(translate("es", "status.sold")).toBe("Vendido"));
  it("falls back to English for missing keys", () => expect(translate("ur", "leads.subtitle")).toMatch(/road to a sale/));
  it("English is complete and partial languages report below 100%", () => { expect(coverage("en")).toBe(100); expect(coverage("ur")).toBeLessThan(100); });
  it("unknown nav labels stay untranslated", () => expect(navLabel("es", "Stipulations")).toBe("Stipulations"));
});
