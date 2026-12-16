import { describe, it, expect } from "vitest";
import { dailyPolicySchema, centralDeliveryDay, prepareDailyRows, waitingNote } from "./daily-sync";
const p = { enabled: true, updatePrice: true, updateMileage: true, addNew: false, presentAvailable: false, flagMissing: false, photos: "covers", autoApprove: false, confirmation: "ENABLE DAILY HILINE SYNC" };
describe("daily owner policies", () => {
  it("requires a one-time explicit daily authorization", () => { expect(dailyPolicySchema.safeParse({ ...p, confirmation: "" }).success).toBe(false); expect(dailyPolicySchema.safeParse(p).success).toBe(true); });
  it("does not authorize automatic display with ordinary daily confirmation", () => { expect(dailyPolicySchema.safeParse({ ...p, autoApprove: true }).success).toBe(false); });
  it("accepts explicit separate automatic display confirmation", () => { expect(dailyPolicySchema.safeParse({ ...p, autoApprove: true, confirmation: "ENABLE DAILY HILINE SYNC AND AUTO APPROVE PHOTOS" }).success).toBe(true); });
  it("requires today's Central delivery, not yesterday's stale file", () => { expect(centralDeliveryDay("2026-11-15T07:00:00Z", new Date("2026-11-15T08:35:00Z"))).toBe(true); expect(centralDeliveryDay("2026-11-15T05:59:00Z", new Date("2026-11-15T08:35:00Z"))).toBe(false); });
  it("uses Central daylight time in summer", () => { expect(centralDeliveryDay("2026-07-15T05:01:00Z", new Date("2026-07-15T07:35:00Z"))).toBe(true); });
  it("rejects wrong rooftop and duplicate identities", () => { const h = ["DealerId", "VIN", "Stock #"]; const text = [h.join(","), ...Array.from({length:3}, () => "OtherDealer,1HGCM82633A004352,A1")].join("\n"); expect(() => prepareDailyRows(text, h, {vin:"VIN",stock_number:"Stock #"})).toThrow(); });
});
describe("waiting status", () => {
  const now = new Date("2026-12-16T11:47:08Z");
  it("records the reported file time, size and check time for a stale delivery", () => {
    expect(waitingNote("2026-11-19T08:36:27Z", 1617427, now)).toBe("Waiting for today's Central-time DealerSync delivery; file on the DealerSync receiving server last changed 2026-11-19T08:36:27Z (1,617,427 bytes); bridge checked 2026-12-16T11:47:08Z; no inventory changed");
  });
  it("never repeats an unreadable or future file time", () => {
    expect(waitingNote("not-a-date", 10, now)).toContain("file time not readable");
    expect(waitingNote("2027-01-01T00:00:00Z", 10, now)).toContain("file time not readable");
  });
});
