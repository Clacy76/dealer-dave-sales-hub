import { describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>> }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: null } }) },
  rpc: async () => ({ data: [], error: null }),
  from: (table: string) => {
    let rows = table === "memberships" ? [...db.rows] : [];
    const chain = {
      select: () => chain,
      eq: (column: string, value: unknown) => { rows = rows.filter(r => r[column] === value); return chain; },
      is: (column: string, value: unknown) => { rows = rows.filter(r => r[column] === value); return chain; },
      order: () => chain,
      in: () => chain,
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve),
    }; return chain;
  },
} }));
import { teamQuery } from "../queries";
async function read() {
  const fn = teamQuery("dealer").queryFn;
  if (typeof fn !== "function") throw new Error("Query function missing");
  return fn({} as never);
}
describe("shared team lineup after profile deletion", () => {
  it("excludes removed profiles but retains normally deactivated staff", async () => {
    db.rows = [
      { id: "active", dealership_id: "dealer", user_id: "a", active: true, removed_at: null },
      { id: "deactivated", dealership_id: "dealer", user_id: "b", active: false, removed_at: null },
      { id: "removed", dealership_id: "dealer", user_id: "c", active: false, removed_at: "2026-12-11" },
      { id: "other", dealership_id: "other", user_id: "d", active: true, removed_at: null },
    ];
    expect((await read()).map(row => row.id)).toEqual(["active", "deactivated"]);
  });
  it("authorized reactivation returns the profile to shared team readers", async () => {
    db.rows = [{ id: "restored", dealership_id: "dealer", user_id: "a", active: true, removed_at: null }];
    expect((await read()).map(row => row.id)).toEqual(["restored"]);
  });
});
