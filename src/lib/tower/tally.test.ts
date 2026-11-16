import { describe, it, expect } from "vitest";
import { tally, markGlyph } from "./tally";
describe("sales tower tally", () => {
  it("whole delivery is one X for the salesperson", () => {
    const t = tally([{ id: "a", date: "2026-03-04T12:00:00Z", credited: ["u1"] }], 2026);
    expect(t.byPerson.get("u1")!.total).toBe(1);
    expect(markGlyph(t.byPerson.get("u1")!.months[2]![0]!.share)).toBe("X");
  });
  it("half split gives each 0.5 with a slash and counts once for the store", () => {
    const t = tally([{ id: "a", date: "2026-03-04T12:00:00Z", credited: ["u1", "u2"] }, { id: "b", date: "2026-03-09T12:00:00Z", credited: ["u1"] }], 2026);
    expect(t.byPerson.get("u1")!.total).toBe(1.5);
    expect(t.byPerson.get("u2")!.total).toBe(0.5);
    expect(markGlyph(0.5)).toBe("/");
    expect(t.store).toBe(2);
  });
  it("ignores other years and uncredited deliveries", () => {
    const t = tally([{ id: "a", date: "2025-12-30T12:00:00Z", credited: ["u1"] }, { id: "b", date: "2026-01-02T12:00:00Z", credited: [] }], 2026);
    expect(t.store).toBe(0);
  });
});
