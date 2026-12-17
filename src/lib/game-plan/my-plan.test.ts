import { describe, expect, it } from "vitest";
import { applyCoach, buildMyPlan } from "./my-plan";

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
    expect(plan.map((i) => i.id)).toEqual(["appt:a1", "appt:a2", "task:t1", "task:t2", "lead:l1", "target:g1", "habit:facebook", "habit:instagram", "habit:posts-ready"]);
    expect(plan[2]!.text).toBe("Overdue follow-up: Call back about trade (Cy Poe)");
    expect(plan[3]!.text).toBe("Follow-up due today: Send photos");
    expect(plan[5]!.text).toBe("Manager's target: 25 Calls");
    expect(plan.every((i) => !i.done)).toBe(true);
  });
  it("always includes 25 phone calls and the Facebook and Instagram posts unless the manager set that target", () => {
    const bare = buildMyPlan({ appointments: [], tasks: [], newLeads: [], targets: [] }, now);
    expect(bare.map((i) => i.text)).toEqual(["Make 25 phone calls", "Post on Facebook today", "Post on Instagram today", "Have tomorrow's posts made and ready (photo and caption)"]);
    expect(buildMyPlan({ appointments: [], tasks: [], newLeads: [], targets: [{ id: "g2", label: "Social posts", quantity: 2 }] }, now).map((i) => i.id)).toEqual(["target:g2", "habit:calls", "habit:posts-ready"]);
  });
  it("lets the AI reorder, tip and add up to three extras, but never change, invent or drop a recorded item", () => {
    const base = buildMyPlan(facts, now, [{ id: "task:t1", text: "old", done: true }]);
    const out = applyCoach(base, { order: ["task:t1", "appt:zz", "appt:a1", "task:t1"], notes: [{ id: "habit:facebook", note: " Show a clean trade-in " }, { id: "made:up", note: "x" }], extras: ["Tidy your desk", "Tidy your desk", "b", "c", "d"] }, [{ id: "ai:5", text: "b", done: true }]);
    expect(out.slice(0, 2).map((i) => i.id)).toEqual(["task:t1", "appt:a1"]);
    expect(out.filter((i) => !i.id.startsWith("ai:")).map((i) => i.id).sort()).toEqual(base.map((i) => i.id).sort());
    expect(out.find((i) => i.id === "task:t1")).toMatchObject({ text: base.find((i) => i.id === "task:t1")!.text, done: true });
    expect(out.find((i) => i.id === "habit:facebook")!.note).toBe("Show a clean trade-in");
    expect(out.filter((i) => i.id.startsWith("ai:")).map((i) => [i.text, i.done])).toEqual([["Tidy your desk", false], ["b", true], ["c", false]]);
  });
  it("keeps checked items checked when rebuilt", () => {
    const again = buildMyPlan(facts, now, [{ id: "task:t1", text: "old", done: true }, { id: "gone", text: "x", done: true }]);
    expect(again.filter((i) => i.done).map((i) => i.id)).toEqual(["task:t1"]);
  });
});
