import { describe, it, expect } from "vitest";
import { mergeActivity, needsMe } from "./activity-queue";
const now = Date.parse("2026-11-09T12:00:00Z");
const h = (id: string, o: object = {}) => ({ conversation_id: id, customer_first_name: "Ana", reason: null, status: "requested", requested_at: "2026-11-09T11:00:00Z", sla_due_at: "2026-11-09T13:00:00Z", claimed_by: null, ack_at: null, ...o });
const a = (id: string, kind: string, entity: string | null, o: object = {}) => ({ id, kind, priority: "normal", title: kind, body: "", link_path: null, entity_id: entity, event_at: "2026-11-09T11:30:00Z", read_at: null, ...o });
describe("customer activity", () => {
  it("a handoff appears once, not also as an alert", () => {
    const r = mergeActivity([h("c1")], [a("1", "handoff", "c1"), a("2", "handoff_escalation", "c1")], "me", now);
    expect(r).toHaveLength(1); expect(r[0]!.kind).toBe("handoff");
  });
  it("overdue handoff sorts first and is urgent", () => {
    const r = mergeActivity([h("c1"), h("c2", { sla_due_at: "2026-11-09T11:10:00Z" })], [a("3", "lead", "x", { priority: "high" })], "me", now);
    expect(r[0]!.key).toBe("h:c2"); expect(r[0]!.urgent).toBe(true);
  });
  it("repeat alerts for the same thing collapse to one", () => expect(mergeActivity([], [a("1", "qr_scan", "v1"), a("2", "qr_scan", "v1")], "me", now)).toHaveLength(1));
  it("unread count matches visible unread items", () => {
    const r = mergeActivity([h("c1")], [a("1", "lead", "l1"), a("2", "lead", "l2", { read_at: "x" }), a("3", "handoff", "c1")], "me", now);
    expect(needsMe(r)).toBe(2);
  });
  it("someone else's claimed handoff is not my action", () => expect(mergeActivity([h("c1", { status: "claimed", claimed_by: "other" })], [], "me", now)).toHaveLength(0));
});
