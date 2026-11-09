import { describe, it, expect } from "vitest";
import { startOfWeek, weekDays, bookingWindow } from "./week";
describe("calendar week", () => {
  it("starts on Sunday and has 7 days", () => {
    const s = startOfWeek(new Date(2026, 10, 11));
    expect(s.getDay()).toBe(0);
    expect(s.getDate()).toBe(8);
    expect(weekDays(s).map(d => d.getDate())).toEqual([8, 9, 10, 11, 12, 13, 14]);
  });
  it("booking window ends after duration", () => {
    const r = bookingWindow("2026-11-12", "10:00", 45, new Date(2026, 10, 9));
    expect("starts" in r && r.ends.getTime() - r.starts.getTime()).toBe(45 * 60000);
  });
  it("rejects past times and bad lengths", () => {
    expect(bookingWindow("2026-11-01", "10:00", 30, new Date(2026, 10, 9))).toHaveProperty("error");
    expect(bookingWindow("2026-11-12", "10:00", 5, new Date(2026, 10, 9))).toHaveProperty("error");
  });
});
