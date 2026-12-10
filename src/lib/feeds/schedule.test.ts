import { describe, expect, it } from "vitest";
import { nextDailyRun, nextRunAfterSuccess } from "./schedule";

describe("feed schedule after 6 a.m. Central export", () => {
  it("runs at 6:30 Central the same day when before it (CST, UTC-6)", () => {
    expect(nextDailyRun(new Date("2026-12-10T10:00:00Z")).toISOString()).toBe("2026-12-10T12:30:00.000Z");
  });
  it("rolls to the next day once 6:30 Central has passed", () => {
    expect(nextDailyRun(new Date("2026-12-10T18:00:00Z")).toISOString()).toBe("2026-12-11T12:30:00.000Z");
  });
  it("follows daylight time (CDT, UTC-5)", () => {
    expect(nextDailyRun(new Date("2026-07-01T05:00:00Z")).toISOString()).toBe("2026-07-01T11:30:00.000Z");
  });
  it("keeps short intervals unchanged", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    expect(nextRunAfterSuccess(now, 360).getTime() - now.getTime()).toBe(360 * 60_000);
  });
});
