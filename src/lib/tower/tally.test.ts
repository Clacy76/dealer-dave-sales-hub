import { describe, it, expect } from "vitest";
import { tally, markGlyph, weeksInMonth } from "./tally";
const at = (s: string) => new Date(s).toISOString();
describe("sales tower tally", () => {
  it("whole delivery is one X in its week", () => {
    const t = tally([{ id: "a", date: at("2026-11-09T12:00:00"), credited: ["u1"] }], 2026, 10);
    expect(t.byPerson.get("u1")!.total).toBe(1);
    expect(t.byPerson.get("u1")!.cols[1]![0]!.share).toBe(1);
    expect(markGlyph(1)).toBe("X");
  });
  it("half split gives each 0.5 with a slash and counts once for the store", () => {
    const t = tally([{ id: "a", date: at("2026-11-04T12:00:00"), credited: ["u1", "u2"] }, { id: "b", date: at("2026-11-09T12:00:00"), credited: ["u1"] }], 2026, 10);
    expect(t.byPerson.get("u1")!.total).toBe(1.5);
    expect(t.byPerson.get("u2")!.total).toBe(0.5);
    expect(markGlyph(0.5)).toBe("/");
    expect(t.store).toBe(2);
  });
  it("ignores other months and uncredited deliveries", () => {
    const t = tally([{ id: "a", date: at("2026-10-30T12:00:00"), credited: ["u1"] }, { id: "b", date: at("2026-11-02T12:00:00"), credited: [] }], 2026, 10);
    expect(t.store).toBe(0);
  });
  it("November 2026 has 5 week columns, February 2026 has 4", () => {
    expect(weeksInMonth(2026, 10)).toBe(5);
    expect(weeksInMonth(2026, 1)).toBe(4);
  });
});
