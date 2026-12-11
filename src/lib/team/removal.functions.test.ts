import { describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn }; return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { removeTeamProfile, removalSchema } from "./removal.functions";
import { canRemoveTeamProfile } from "./access";
const data = { dealershipId: "00000000-0000-4000-8000-000000000001", userId: "00000000-0000-4000-8000-000000000002", confirmed: true };
const result = { alreadyRemoved: false, clients: 2, conversations: 3, memberships: 2, cards: 1, invitations: 1, tasksRetained: 0, appointmentsRetained: 0 };
const call = removeTeamProfile as unknown as (args: unknown) => Promise<unknown>;
describe("confirmed tenant-only team removal", () => {
  it("requires explicit confirmation and valid dealership/identity", () => {
    expect(removalSchema.safeParse(data).success).toBe(true);
    expect(removalSchema.safeParse({ ...data, confirmed: false }).success).toBe(false);
    expect(removalSchema.safeParse({ ...data, dealershipId: "" }).success).toBe(false);
  });
  it("uses only the signed-in atomic tenant RPC, never global deletion", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: result, error: null });
    await expect(call({ data, context: { supabase: { rpc } } })).resolves.toEqual(result);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("remove_team_profile", { _dealership_id: data.dealershipId, _user_id: data.userId });
  });
  it("propagates authoritative ownership and access denials without claiming success", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "Owner profiles are protected" } });
    await expect(call({ data, context: { supabase: { rpc } } })).rejects.toThrow("Owner profiles are protected");
  });
  it("does not accept a malformed success receipt", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    await expect(call({ data, context: { supabase: { rpc } } })).rejects.toThrow();
  });
  it("hides deletion from ordinary staff, self, and any owner-level secondary role", () => {
    const staff = [{ user_id: "rep", role: "consultant" as const }];
    expect(canRemoveTeamProfile(["sales_manager"], "manager", "rep", staff)).toBe(true);
    expect(canRemoveTeamProfile(["finance_manager"], "manager", "rep", staff)).toBe(true);
    expect(canRemoveTeamProfile(["consultant"], "manager", "rep", staff)).toBe(false);
    expect(canRemoveTeamProfile(["owner"], "rep", "rep", staff)).toBe(false);
    for (const role of ["owner", "general_manager", "general_sales_manager"] as const) {
      expect(canRemoveTeamProfile(["owner"], "manager", "rep", [...staff, { user_id: "rep", role }])).toBe(false);
    }
  });
});
