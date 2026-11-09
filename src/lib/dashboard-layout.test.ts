import { describe, it, expect } from "vitest";
import { DEFAULT_LAYOUT, moveBlock, nudge, switchColumn, normalizeLayout, groupRuns } from "./dashboard-layout";

describe("dashboard layout", () => {
  it("moves quick actions to the top of the side column", () => {
    expect(nudge(nudge(DEFAULT_LAYOUT, "quick", -1), "quick", -1).side[0]).toBe("quick");
  });
  it("splits a scoreboard tile into the other column", () => {
    const l = switchColumn(DEFAULT_LAYOUT, "kpi-messages");
    expect(l.main).not.toContain("kpi-messages");
    expect(l.side.at(-1)).toBe("kpi-messages");
  });
  it("moves within the same column to the right slot", () => {
    expect(moveBlock(DEFAULT_LAYOUT, "kpi-messages", "main", 3).main.slice(0, 3)).toEqual(["kpi-followups", "kpi-appts", "kpi-messages"]);
  });
  it("repairs saved layouts with missing or bogus blocks", () => {
    const l = normalizeLayout({ side: ["quick", "bogus", "quick"], main: ["spotlight"] });
    expect([...l.side, ...l.main].sort()).toEqual([...DEFAULT_LAYOUT.side, ...DEFAULT_LAYOUT.main].sort());
  });
  it("groups only adjacent scoreboard tiles", () => {
    expect(groupRuns(["kpi-messages", "kpi-appts", "next", "kpi-followups"])).toEqual([["kpi-messages", "kpi-appts"], "next", ["kpi-followups"]]);
  });
});
