import { describe, expect, it } from "vitest";
import { isUrgentActive, statusActions, supportError, ticketInput, ticketLabel } from "./support";

describe("support tickets", () => {
  it("shows the ticket number with the DIQ prefix", () => { expect(ticketLabel(1001)).toBe("DIQ-1001"); });
  it("accepts urgent priority and rejects unknown priority or category", () => {
    const base = { subject: "Printer offline", category: "printing_qr", description: "Label printer shows offline." };
    expect(ticketInput.safeParse({ ...base, priority: "urgent" }).success).toBe(true);
    expect(ticketInput.safeParse({ ...base, priority: "critical" }).success).toBe(false);
    expect(ticketInput.safeParse({ ...base, priority: "low", category: "gossip" }).success).toBe(false);
  });
  it("requires a real subject and description", () => {
    expect(ticketInput.safeParse({ subject: " a ", category: "other", priority: "normal", description: "Long enough text." }).success).toBe(false);
    expect(ticketInput.safeParse({ subject: "Subject", category: "other", priority: "normal", description: "short" }).success).toBe(false);
  });
  it("highlights urgent tickets only while unresolved", () => {
    expect(isUrgentActive({ priority: "urgent", status: "open" })).toBe(true);
    expect(isUrgentActive({ priority: "urgent", status: "resolved" })).toBe(false);
    expect(isUrgentActive({ priority: "high", status: "open" })).toBe(false);
  });
  it("offers Open / In Progress / Resolved / Reopen by current status", () => {
    expect(statusActions("open").map((a) => a.label)).toEqual(["In Progress", "Resolved"]);
    expect(statusActions("in_progress").map((a) => a.label)).toEqual(["Open", "Resolved"]);
    expect(statusActions("resolved")).toEqual([{ to: "open", label: "Reopen" }]);
  });
  it("never shows raw database errors", () => {
    expect(supportError("Ticket not available")).toBe("That ticket isn't available to your account.");
    expect(supportError('relation "x" does not exist')).not.toContain("relation");
  });
});
