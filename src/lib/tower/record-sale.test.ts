import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ status: "negotiating", deals: [] as { id: string; status: string }[], failure: "", calls: [] as { table: string; steps: unknown[][] }[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const call = { table, steps: [] as unknown[][] }; state.calls.push(call);
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "neq", "single", "order", "limit", "update"]) chain[method] = (...args: unknown[]) => { call.steps.push([method, ...args]); return chain; };
  chain["then"] = (resolve: (v: unknown) => void) => {
    const write = call.steps.some(s => s[0] === "update");
    resolve({ data: write ? { id: "saved" } : table === "deals" ? state.deals : { id: "customer", status: state.status }, error: state.failure === `${table}-${write ? "write" : "read"}` ? new Error("denied") : null });
  };
  return chain;
} } }));
import { canCloseBoardDeal, recordBoardSale } from "./record-sale";
const run = () => recordBoardSale("dealer", "rep", "customer");
beforeEach(() => { state.status = "negotiating"; state.deals = []; state.failure = ""; state.calls = []; });
const writes = () => state.calls.filter(c => c.steps.some(s => s[0] === "update"));
describe("confirmed board sales", () => {
  it("records a customer sale without inventing a deal or modifying stock", async () => {
    const start = Date.now(); await run(); expect(writes()).toHaveLength(1);
    const patch = writes()[0]?.steps.find(s => s[0] === "update")?.[1] as { updated_at: string };
    expect(new Date(patch.updated_at).getTime()).toBeGreaterThanOrEqual(start);
    expect(new Date(patch.updated_at).getTime()).toBeLessThanOrEqual(Date.now());
    expect(writes()[0]?.table).toBe("customers");
    expect(writes()[0]?.steps).toContainEqual(["update", { status: "sold", updated_at: expect.any(String) }]);
    expect(writes()[0]?.steps).toContainEqual(["eq", "assigned_to", "rep"]);
    expect(writes()[0]?.steps).toContainEqual(["eq", "status", "negotiating"]);
    expect(writes()[0]?.steps).toContainEqual(["single"]);
    for (const call of state.calls) expect(call.steps).toContainEqual(["eq", "dealership_id", "dealer"]);
  });
  it.each(["approved", "fi_handoff"])("closes an %s deal before recording the board", async status => {
    state.deals = [{ id: "deal", status }]; await run();
    expect(writes().map(c => c.table)).toEqual(["deals", "customers"]);
    expect(writes()[0]?.steps).toContainEqual(["eq", "status", status]);
  });
  it.each(["working", "pending_approval", "declined"])("never bypasses approval for %s", async status => {
    state.deals = [{ id: "deal", status }]; await expect(run()).rejects.toThrow("complete manager approval"); expect(writes()).toHaveLength(0);
  });
  it("refuses ambiguous multiple deals", async () => { state.deals = [{ id: "a", status: "sold" }, { id: "b", status: "approved" }]; await expect(run()).rejects.toThrow("multiple deals"); expect(writes()).toHaveLength(0); });
  it("does not double-count a retry of an already sold customer", async () => { state.status = "sold"; await run(); expect(writes()).toHaveLength(0); });
  it("requires reopening lost leads", async () => { state.status = "lost"; await expect(run()).rejects.toThrow("Reopen"); expect(writes()).toHaveLength(0); });
  it("does not mark the board sold after a denied deal closure", async () => { state.deals = [{ id: "deal", status: "approved" }]; state.failure = "deals-write"; await expect(run()).rejects.toThrow("denied"); expect(writes()).toHaveLength(1); });
  it("reports partial closure and safely retries only the missing board write", async () => {
    state.deals = [{ id: "deal", status: "approved" }]; state.failure = "customers-write";
    await expect(run()).rejects.toThrow("completed deal closure is retained");
    state.deals = [{ id: "deal", status: "sold" }]; state.failure = ""; state.calls = []; await run(); expect(writes().map(c => c.table)).toEqual(["customers"]);
  });
  it.each(["customers-read", "deals-read"])("fails closed on %s", async failure => { state.failure = failure; await expect(run()).rejects.toThrow("denied"); expect(writes()).toHaveLength(0); });
  it("only accepts approved, F&I or already sold deals", () => { expect(canCloseBoardDeal("approved")).toBe(true); expect(canCloseBoardDeal("working")).toBe(false); });
});
