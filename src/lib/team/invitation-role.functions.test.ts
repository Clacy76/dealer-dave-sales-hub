import { beforeEach, describe, expect, it, vi } from "vitest";

const writes = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: writes }));
import { invitationRoleSchema, saveInvitationRole } from "./invitation-role.functions";

const input = { dealershipId: "00000000-0000-4000-8000-000000000001", invitationId: "00000000-0000-4000-8000-000000000002", currentRole: "consultant", role: "inventory_staff" };
function chain(result: unknown) {
  const filters = vi.fn();
  const value: Record<string, unknown> = {};
  for (const method of ["select", "eq", "is", "gt", "update", "insert"]) value[method] = (...args: unknown[]) => { filters(method, ...args); return value; };
  value['maybeSingle'] = () => Promise.resolve(result);
  value['then'] = (resolve: (r: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return { value, filters };
}
function run(role = "owner", overrides = {}, active = true) {
  const membership = chain({ data: [{ role }], error: null });
  const invitation = chain({ data: { id: input.invitationId, role: "consultant", accepted_at: null, expires_at: "2099-01-01T00:00:00Z", ...overrides }, error: null });
  const from = vi.fn((table: string) => table === "memberships" ? membership.value : invitation.value);
  return (saveInvitationRole as unknown as (args: unknown) => Promise<unknown>)({ data: input, context: { userId: "manager-id", supabase: { from, rpc: vi.fn().mockResolvedValue({ data: active, error: null }) } } });
}
beforeEach(() => writes.from.mockReset());
describe("pending invitation role edits", () => {
  it("allows employee roles but not ownership", () => {
    expect(invitationRoleSchema.safeParse(input).success).toBe(true);
    expect(invitationRoleSchema.safeParse({ ...input, role: "owner" }).success).toBe(false);
  });
  it("denies consultants before privileged writes", async () => {
    await expect(run("consultant")).rejects.toThrow("Owner or Admin");
    expect(writes.from).not.toHaveBeenCalled();
  });
  it("denies inactive dealerships", async () => {
    await expect(run("owner", {}, false)).rejects.toThrow("Owner or Admin");
    expect(writes.from).not.toHaveBeenCalled();
  });
  it("rejects accepted invitations", async () => {
    await expect(run("owner", { accepted_at: "2026-12-10" })).rejects.toThrow("pending invitation");
    expect(writes.from).not.toHaveBeenCalled();
  });
  it("rejects expired invitations", async () => {
    await expect(run("owner", { expires_at: "2000-01-01" })).rejects.toThrow("pending invitation");
    expect(writes.from).not.toHaveBeenCalled();
  });
  it("protects owner invitations even from an owner", async () => {
    await expect(run("owner", { role: "owner" })).rejects.toThrow("Owner invitations");
    expect(writes.from).not.toHaveBeenCalled();
  });
  it("requires the saved role to match the reviewed role", async () => {
    await expect(run("owner", { role: "sales_manager" })).rejects.toThrow("role changed");
    expect(writes.from).not.toHaveBeenCalled();
  });
  it("saves only this tenant's pending invitation role without any account or email writes", async () => {
    const audit = chain({ error: null });
    const update = chain({ error: null, data: { id: input.invitationId } });
    writes.from.mockImplementation((table: string) => table === "audit_events" ? audit.value : update.value);
    await expect(run("sales_manager")).resolves.toEqual({ ok: true });
    expect(writes.from.mock.calls.map(call => call[0])).toEqual(["audit_events", "invitations"]);
    expect(update.filters).toHaveBeenCalledWith("update", { role: "inventory_staff" });
    expect(update.filters).toHaveBeenCalledWith("eq", "dealership_id", input.dealershipId);
    expect(update.filters).toHaveBeenCalledWith("eq", "id", input.invitationId);
    expect(update.filters).toHaveBeenCalledWith("eq", "role", "consultant");
    expect(update.filters).toHaveBeenCalledWith("is", "accepted_at", null);
    expect(update.filters).toHaveBeenCalledWith("gt", "expires_at", expect.any(String));
  });
  it("fails closed when the audit cannot be saved", async () => {
    writes.from.mockReturnValue(chain({ error: { message: "unavailable" } }).value);
    await expect(run()).rejects.toThrow("Nothing was changed");
    expect(writes.from).toHaveBeenCalledTimes(1);
  });
  it("does not claim success if acceptance or another edit wins the race", async () => {
    writes.from.mockImplementation((table: string) => chain(table === "audit_events" ? { error: null } : { error: null, data: null }).value);
    await expect(run()).rejects.toThrow("no longer pending");
  });
});