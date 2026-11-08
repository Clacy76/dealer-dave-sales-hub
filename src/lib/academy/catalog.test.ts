import { describe, it, expect } from "vitest";
import { academyModules, searchAcademy, keepRealLessons, academyUrl } from "./catalog";
describe("Academy catalog", () => {
  it("includes the real Academy sales process and finance courses", () => {
    const ids = academyModules.map((m) => m.id);
    expect(ids).toContain("sales-process");
    expect(ids).toContain("finance");
  });
  it("drops invented lessons and duplicates from AI suggestions", () => {
    expect(keepRealLessons([{ id: "finance" }, { id: "made-up-course" }, { id: "finance" }]).map((x) => x.id)).toEqual(["finance"]);
  });
  it("search finds the BDC course", () => expect(searchAcademy("BDC")[0]?.id).toBe("bdc"));
  it("deep links go to the Academy site", () => expect(academyUrl("bdc")).toBe("https://dealeriqacademy.co/academy/bdc"));
});
