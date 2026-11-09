import { describe, it, expect } from "vitest";
import { stipActions, progress, reminderPlan, sniffMime } from "./states";
describe("stip rules", () => {
  it("salespeople cannot accept or reject", () => expect(stipActions("uploaded", "not_scanned", false).map((a) => a.action)).toEqual([]));
  it("F&I can accept an uploaded file", () => expect(stipActions("uploaded", "not_scanned", true).map((a) => a.action)).toContain("accept"));
  it("infected files cannot be accepted", () => expect(stipActions("under_review", "infected", true).map((a) => a.action)).not.toContain("accept"));
  it("complete only when every stip is accepted", () => { expect(progress(["accepted", "uploaded"]).complete).toBe(false); expect(progress(["accepted"]).complete).toBe(true); });
  it("reminders stop when nothing is outstanding", () => expect(reminderPlan("2026-01-01T00:00:00Z", [24], "2026-01-05T00:00:00Z", { outstanding: 0, revoked: false, now: 0 })).toEqual([]));
  it("reminders stop when the link is revoked", () => expect(reminderPlan("2026-01-01T00:00:00Z", [24], "2026-01-05T00:00:00Z", { outstanding: 2, revoked: true, now: 0 })).toEqual([]));
  it("no reminder after the link expires", () => expect(reminderPlan("2026-01-01T00:00:00Z", [24, 168], "2026-01-04T00:00:00Z", { outstanding: 1, revoked: false, now: 0 })).toHaveLength(1));
  it("only PDF, JPEG, PNG by content", () => { expect(sniffMime(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe("application/pdf"); expect(sniffMime(new Uint8Array([0x4d, 0x5a, 0, 0]))).toBeNull(); });
});
