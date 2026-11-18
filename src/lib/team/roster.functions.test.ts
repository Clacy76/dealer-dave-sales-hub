import { describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { importRoster } from "./roster.functions";

const dealershipId = "00000000-0000-4000-8000-000000000001";
const employee = { full_name: "Synthetic Employee", job_title: "F&I Director", email: "synthetic@example.test", phone: "214-555-1000", role: "consultant" };
function client(role = "owner", active: unknown = true, memberError: unknown = null, activeError: unknown = null) {
  const writes: string[] = []; const scopes: unknown[] = [];
  const sb = {
    rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
      if (name === "dealership_is_active") return { data: active, error: activeError };
      writes.push(name); scopes.push(args['_dealership_id']);
      return { data: { imported: 1, errors: [] }, error: null };
    }),
    from: vi.fn((table: string) => {
      const result = table === "memberships" ? { data: [{ role }], error: memberError } : table === "team_roster_entries" ? { data: { id: "entry", status: "draft", role: "consultant", invitation_id: null }, error: null } : { data: [{ id: "existing-detail" }], error: null };
      const chain: Record<string, unknown> = { then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve) };
      for (const method of ["select", "eq", "limit", "maybeSingle"]) chain[method] = (...args: unknown[]) => { if (method === "eq" && args[0] === "dealership_id") scopes.push(args[1]); return chain; };
      chain['insert'] = () => { writes.push("insert"); return chain; };
      return chain;
    }),
  };
  return { sb, writes, scopes };
}
const run = (sb: unknown) => (importRoster as unknown as (x: unknown) => Promise<{ status: string }[]>)({ data: { dealershipId, rows: [employee], sourceFile: "synthetic.pdf", createInvites: false, sendEmails: false }, context: { supabase: sb, userId: "verified-user" } });
describe("roster server authorization", () => {
  it("denies ordinary staff before any roster write", async () => { const c = client("consultant"); await expect(run(c.sb)).rejects.toThrow("active dealership owner"); expect(c.writes).toEqual([]); });
  it("denies inactive dealership before any write", async () => { const c = client("owner", false); await expect(run(c.sb)).rejects.toThrow("active dealership owner"); expect(c.writes).toEqual([]); });
  it("fails closed on membership query errors", async () => { const c = client("owner", true, { message: "error" }); await expect(run(c.sb)).rejects.toThrow(); expect(c.writes).toEqual([]); });
  it("fails closed on active RPC errors and null", async () => { for (const c of [client("owner", true, null, { message: "error" }), client("owner", null)]) { await expect(run(c.sb)).rejects.toThrow(); expect(c.writes).toEqual([]); } });
  it("uses authorized tenant RPC and consultant permission, not job title", async () => {
    const c = client(); const result = await run(c.sb);
    expect(c.sb.rpc).toHaveBeenCalledWith("import_team_roster", { _dealership_id: dealershipId, _rows: [{ full_name: employee.full_name, email: employee.email, phone: employee.phone, role: "consultant" }], _source_file: "synthetic.pdf" });
    expect(result[0]?.status).toBe("Roster saved · no access granted"); expect(c.writes).toEqual(["import_team_roster"]);
    expect(c.scopes.length).toBeGreaterThan(2); expect(new Set(c.scopes)).toEqual(new Set([dealershipId]));
  });
});