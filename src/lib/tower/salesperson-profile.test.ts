import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ calls: [] as { table: string; steps: unknown[][] }[], fail: false, missing: false }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const call = { table, steps: [] as unknown[][] }; mock.calls.push(call);
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "not", "gte", "lt", "order", "limit", "single", "maybeSingle"]) chain[method] = (...args: unknown[]) => { call.steps.push([method, ...args]); return chain; };
  chain["then"] = (resolve: (v: unknown) => void) => resolve({ data: table === "profiles" ? { id: "rep", full_name: "Test Rep" } : table === "sales_goals" ? { units: 12 } : [], count: mock.missing ? null : 1234, error: mock.fail ? new Error("denied") : null });
  return chain;
} } }));
import { salespersonProfileQuery } from "./salesperson-profile";
const run = () => salespersonProfileQuery("dealer", "rep", 2026, 11).queryFn!({} as never);
beforeEach(() => { mock.calls = []; mock.fail = false; mock.missing = false; });
describe("salesperson activity reads", () => {
  it("scopes every activity request to the selected store and person", async () => {
    await run();
    for (const call of mock.calls.filter(c => c.table !== "profiles")) {
      expect(call.steps).toContainEqual(["eq", "dealership_id", "dealer"]);
      expect(call.steps).toContainEqual(["eq", call.table === "sales_goals" ? "user_id" : "assigned_to", "rep"]);
    }
    expect(mock.calls.find(c => c.table === "profiles")?.steps).toContainEqual(["eq", "id", "rep"]);
  });
  it("uses exact totals beyond one response page, independently of 20-row previews", async () => {
    const result = await run(); expect(result).toMatchObject({ active: 1234, newLeads: 1234, sold: 1234, open: 1234, overdue: 1234, completed: 1234, goal: 12 });
    expect(mock.calls.filter(c => c.steps.some(s => s[0] === "select" && typeof s[2] === "object"))).toHaveLength(6);
    expect(mock.calls.filter(c => c.steps.some(s => s[0] === "limit"))).toHaveLength(2);
  });
  it("counts current active/open/overdue separately from monthly created/sold/completed activity", async () => {
    await run();
    expect(mock.calls[1]?.steps).toContainEqual(["not", "status", "in", "(sold,lost)"]);
    expect(mock.calls[2]?.steps).toContainEqual(["gte", "created_at", new Date(2026, 11, 1).toISOString()]);
    expect(mock.calls[3]?.steps).toContainEqual(["eq", "status", "sold"]);
    expect(mock.calls[3]?.steps).toContainEqual(["lt", "updated_at", new Date(2027, 0, 1).toISOString()]);
    expect(mock.calls[5]?.steps).toContainEqual(["eq", "status", "open"]);
    expect(mock.calls[5]?.steps.some(s => s[0] === "lt" && s[1] === "due_at")).toBe(true);
    expect(mock.calls[6]?.steps).toContainEqual(["gte", "completed_at", new Date(2026, 11, 1).toISOString()]);
  });
  it("fails closed on denied reads rather than displaying zero stats", async () => { mock.fail = true; await expect(run()).rejects.toThrow("denied"); });
  it("does not turn missing counts into zero stats", async () => { mock.missing = true; await expect(run()).rejects.toThrow("Stats unavailable"); });
});
