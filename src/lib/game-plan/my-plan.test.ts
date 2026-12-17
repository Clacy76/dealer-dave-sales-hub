import { describe, expect, it } from "vitest";
import { buildMyPlan } from "./my-plan";

const now = new Date("2026-12-17T15:00:00Z");
const facts = {
  appointments: [{ id: "a2", starts_at: "2026-12-17T21:00:00Z", kind: "delivery", customer: "Ann Lee" }, { id: "a1", starts_at: "2026-12-17T16:00:00Z", kind: "test_drive", customer: "Bo Ray" }],
  tasks: [{ id: "t1", title: "Call back about trade", due_at: "2026-12-16T15:00:00Z", customer: "Cy Poe" }, { id: "t2", title: "Send photos", due_at: "2026-12-17T22:00:00Z", customer: null }],
  newLeads: [{ id: "l1", name: "Di Fox" }],
  targets: [{ id: "g1", label: "Calls", quantity: 25 }],
};

describe("my game plan", () => {
  it("lists appointments by time, then follow-ups, new leads and the manager's targets, from real records only", () => {
    const plan = buildMyPlan(facts, now);
    expect(plan.map((i) => i.id)).toEqual(["appt:a1", "appt:a2", "task:t1", "task:t2", "lead:l1", "target:g1"]);
    expect(plan[2]!.text).toBe("Overdue follow-up: Call back about trade (Cy Poe)");
    expect(plan[3]!.text).toBe("Follow-up due today: Send photos");
    expect(plan[5]!.text).toBe("Manager's target: 25 Calls");
    expect(plan.every((i) => !i.done)).toBe(true);
  });
  it("is empty when there is nothing on record, and keeps checked items checked when rebuilt", () => {
    expect(buildMyPlan({ appointments: [], tasks: [], newLeads: [], targets: [] }, now)).toEqual([]);
    const again = buildMyPlan(facts, now, [{ id: "task:t1", text: "old", done: true }, { id: "gone", text: "x", done: true }]);
    expect(again.filter((i) => i.done).map((i) => i.id)).toEqual(["task:t1"]);
  });
});
