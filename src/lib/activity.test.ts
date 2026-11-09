import { describe, it, expect } from "vitest";
import { activityLabel, activityGroup, pageRange } from "./activity";
describe("activity", () => {
  it("humanizes action keys", () => { expect(activityLabel("paperwork.sim_send")).toBe("Paperwork sim send"); });
  it("groups by prefix", () => { expect(activityGroup("deal.status_change")).toBe("deal"); });
  it("pages 25 at a time", () => { expect(pageRange(0)).toEqual([0, 24]); expect(pageRange(2)).toEqual([50, 74]); expect(pageRange(-1)).toEqual([0, 24]); });
});
