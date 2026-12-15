import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ fail: "", calls: [] as { table: string; steps: unknown[][] }[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const call = { table, steps: [] as unknown[][] }; state.calls.push(call);
  const chain: Record<string, unknown> = {};
  for (const method of ["update", "select", "eq", "single"]) chain[method] = (...args: unknown[]) => { call.steps.push([method, ...args]); return chain; };
  chain["then"] = (resolve: (v: unknown) => void) => resolve({ data: { id: "saved" }, error: state.fail === table ? new Error("denied") : null }); return chain;
} } }));
import { saveDealStatus } from "./status";
beforeEach(() => { state.fail = ""; state.calls = []; });
describe("worksheet sold status", () => {
  it("synchronizes a confirmed sold closure to the selected dealer's board", async () => {
    expect(await saveDealStatus("dealer", "deal", "customer", { status: "sold" })).toEqual({ boardSaved: true });
    expect(state.calls.map(c => c.table)).toEqual(["deals", "customers"]);
    for (const call of state.calls) { expect(call.steps).toContainEqual(["eq", "dealership_id", "dealer"]); expect(call.steps).toContainEqual(["single"]); }
    expect(state.calls[1]?.steps).toContainEqual(["eq", "id", "customer"]);
    expect(state.calls[1]?.steps).toContainEqual(["update", { status: "sold", updated_at: expect.any(String) }]);
  });
  it("never changes board status when the guarded deal closure fails", async () => { state.fail = "deals"; await expect(saveDealStatus("dealer", "deal", "customer", { status: "sold" })).rejects.toThrow("denied"); expect(state.calls).toHaveLength(1); });
  it("reports partial board synchronization without discarding the completed deal", async () => { state.fail = "customers"; expect(await saveDealStatus("dealer", "deal", "customer", { status: "sold" })).toEqual({ boardSaved: false }); });
  it.each(["pending_approval", "approved", "fi_handoff", "lost"])("does not mark the customer sold during %s", async status => { await saveDealStatus("dealer", "deal", "customer", { status }); expect(state.calls).toHaveLength(1); });
});
