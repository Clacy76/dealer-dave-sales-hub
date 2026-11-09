import { describe, it, expect } from "vitest";
import { badgeText, matches, lockScreenText, MUTABLE } from "./alerts";
describe("alerts", () => {
  it("badge shows exact count, capped at 99+", () => { expect(badgeText(0)).toBe(""); expect(badgeText(7)).toBe("7"); expect(badgeText(120)).toBe("99+"); });
  it("unread filter only shows unread", () => { expect(matches({ kind: "lead", read_at: "x" }, "unread")).toBe(false); expect(matches({ kind: "lead", read_at: null }, "unread")).toBe(true); });
  it("handoff filter includes escalations", () => { expect(matches({ kind: "handoff_escalation", read_at: null }, "handoffs")).toBe(true); });
  it("lock-screen text has no customer details", () => { expect(lockScreenText({ kind: "customer_message" })).toBe("DealerIQ: Customer messages"); });
  it("handoffs and deal approvals cannot be muted", () => { expect(MUTABLE).not.toContain("handoff"); expect(MUTABLE).not.toContain("deal_approval"); });
});
