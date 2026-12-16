import { describe, expect, it } from "vitest";
import { allRows, elapsed, leadSearch, summarizeLeads, type ProgressionRows } from "./lead-progression";

const now = Date.parse("2026-12-15T18:00:00Z");
const base = (): ProgressionRows => ({
  customers: [{ id: "a", status: "contacted", created_at: "2026-12-01T00:00:00Z" }, { id: "b", status: "new", created_at: "2026-12-10T00:00:00Z" }],
  conversations: [{ id: "ca", customer_id: "a", channel: "web_chat" }, { id: "cb", customer_id: "b", channel: "phone" }, { id: "cx", customer_id: "other-dealer-lead", channel: "phone" }],
  messages: [], sessions: [], tasks: [], appointments: [], audits: [],
});

describe("lead progression", () => {
  it("attributes activity only through linked ids", () => {
    const d = base();
    d.messages = [
      { conversation_id: "ca", kind: "customer", created_at: "2026-12-14T10:00:00Z" },
      { conversation_id: "ca", kind: "dave", created_at: "2026-12-14T10:01:00Z" },
      { conversation_id: "ca", kind: "note", created_at: "2026-12-15T10:00:00Z" },
      { conversation_id: "cb", kind: "staff", created_at: "2026-12-13T09:00:00Z" },
      { conversation_id: "cx", kind: "customer", created_at: "2026-12-15T12:00:00Z" },
      { conversation_id: "unknown", kind: "staff", created_at: "2026-12-15T12:00:00Z" },
    ];
    d.sessions = [{ customer_id: null, updated_at: "2026-12-15T17:00:00Z" }, { customer_id: "b", updated_at: "2026-12-12T08:00:00Z" }];
    const r = summarizeLeads(d, now);
    expect([...r.keys()]).toEqual(["a", "b"]);
    expect(r.get("a")).toMatchObject({ lastCustomer: { at: "2026-12-14T10:00:00Z", channel: "web_chat" }, lastAssistant: "2026-12-14T10:01:00Z", lastStaff: null });
    expect(r.get("b")).toMatchObject({ lastCustomer: null, lastAssistant: "2026-12-12T08:00:00Z", lastStaff: { at: "2026-12-13T09:00:00Z", channel: "phone" } });
  });

  it("uses the earliest open follow-up as the next step and marks it overdue", () => {
    const d = base();
    d.tasks = [{ customer_id: "a", title: "Call back", due_at: "2026-12-16T15:00:00Z" }, { customer_id: "a", title: "Confirm test drive", due_at: "2026-12-14T15:00:00Z" }, { customer_id: null, title: "Unlinked", due_at: "2026-12-01T00:00:00Z" }];
    d.appointments = [{ customer_id: "a", kind: "visit", starts_at: "2026-12-15T19:00:00Z" }, { customer_id: "b", kind: "test_drive", starts_at: "2026-12-17T19:00:00Z" }, { customer_id: "b", kind: "visit", starts_at: "2026-12-14T19:00:00Z" }];
    const r = summarizeLeads(d, now);
    expect(r.get("a")?.next).toEqual({ kind: "task", title: "Confirm test drive", at: "2026-12-14T15:00:00Z", overdue: true });
    expect(r.get("b")?.next).toEqual({ kind: "appointment", title: "test_drive", at: "2026-12-17T19:00:00Z", overdue: false });
  });

  it("reports time in stage only from a matching recorded change", () => {
    const d = base();
    expect(summarizeLeads(d, now).get("a")?.stageSince).toBeNull();
    expect(summarizeLeads(d, now).get("b")?.stageSince).toBe("2026-12-10T00:00:00Z");
    d.audits = [
      { entity_id: "a", created_at: "2026-12-05T00:00:00Z", details: { status: ["new", "contacted"] } },
      { entity_id: "a", created_at: "2026-12-09T00:00:00Z", details: { status: ["contacted", "contacted"], assigned_to: [null, "u"] } },
      { entity_id: "b", created_at: "2026-12-11T00:00:00Z", details: { status: ["new", "qualified"] } },
    ];
    const r = summarizeLeads(d, now);
    expect(r.get("a")?.stageSince).toBe("2026-12-05T00:00:00Z");
    // b's visible history ends in a different stage than its current one, so it proves nothing newer than creation.
    expect(r.get("b")?.stageSince).toBe("2026-12-10T00:00:00Z");
  });

  it("accepts only known list state", () => {
    expect(leadSearch({ view: "board", stage: "sold", q: 5551234, rep: "unassigned", overdue: true })).toEqual({ view: "board", stage: "sold", q: "5551234", rep: "unassigned", overdue: true });
    expect(leadSearch({ view: "grid", stage: "delivered", q: "  ", rep: "Gary", overdue: "yes" })).toEqual({});
  });

  it("keeps reading past a short page and formats elapsed time", async () => {
    const data = [1, 2, 3, 4, 5];
    const rows = await allRows<number>((from) => Promise.resolve({ data: data.slice(from, from + 2), error: null }));
    expect(rows).toEqual(data);
    await expect(allRows(() => Promise.resolve({ data: null, error: { message: "denied" } }))).rejects.toThrow("denied");
    expect([elapsed("2026-12-15T17:32:00Z", now), elapsed("2026-12-15T16:00:00Z", now), elapsed("2026-12-13T18:00:00Z", now)]).toEqual(["28 min", "2 hrs", "2 days"]);
  });
});
