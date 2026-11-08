import { describe, it, expect } from "vitest";
import { agentsForRoles, sanitizeProposals } from "./catalog";

describe("assistant agents & proposals", () => {
  it("salespeople get Sales Copilot and BDC, not Desk Manager", () => {
    expect(agentsForRoles(["consultant"]).map((a) => a.id)).toEqual(["sales", "bdc"]);
  });
  it("managers also get Desk Manager", () => {
    expect(agentsForRoles(["sales_manager"]).map((a) => a.id)).toContain("desk");
  });
  it("drops appointment proposals with no authorized customer", () => {
    expect(sanitizeProposals([{ type: "appointment", starts_at: "2026-11-10T15:00:00Z", kind: "visit", minutes: 30 }], { hasCustomer: false, hasConversation: false })).toEqual([]);
  });
  it("drops internal notes with no conversation and caps at 3", () => {
    const t = { type: "task", title: "Call", due_at: "2026-11-10T15:00:00Z" };
    expect(sanitizeProposals([{ type: "note", body: "x" }, t, t, t, t], { hasCustomer: true, hasConversation: false })).toHaveLength(2);
  });
  it("new proposals start pending", () => {
    expect(sanitizeProposals([{ type: "task", title: "Call", due_at: "2026-11-10T15:00:00Z" }], { hasCustomer: false, hasConversation: false })[0]?.status).toBe("pending");
  });
});
