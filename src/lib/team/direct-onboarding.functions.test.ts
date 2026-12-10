import { beforeEach, describe, expect, it, vi } from "vitest";

const admin = vi.hoisted(() => ({ createUser: vi.fn(), deleteUser: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { auth: { admin } } }));

import { directOnboardTeamMember } from "./direct-onboarding.functions";
import { directOnboardingSchema } from "./direct-onboarding";

const dealershipId = "00000000-0000-4000-8000-000000000001";
const input = { dealershipId, fullName: "Synthetic Salesperson", email: "sales@example.test", role: "consultant", temporaryPassword: "private-passphrase", identityVerified: true };
function client(role = "owner", membershipIds: Array<string | null> = ["membership-1"]) {
  const rpc = vi.fn(async (name: string) => {
    if (name === "dealership_is_active") return { data: true, error: null };
    return { data: membershipIds.length ? membershipIds.shift() : null, error: null };
  });
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) chain[method] = () => chain;
  chain['then'] = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [{ role }], error: null }).then(resolve);
  const supabase = { rpc, from: vi.fn(() => chain) };
  return { supabase, rpc };
}
const run = (supabase: unknown) => (directOnboardTeamMember as unknown as (args: unknown) => Promise<Record<string, string>>)({ data: input, context: { supabase, userId: "owner-id" } });

beforeEach(() => { admin.createUser.mockReset(); admin.deleteUser.mockReset(); });

describe("direct salesperson onboarding", () => {
  it("requires a verified identity, strong one-time password and non-owner role", () => {
    expect(directOnboardingSchema.safeParse({ ...input, role: "owner" }).success).toBe(false);
    expect(directOnboardingSchema.safeParse({ ...input, identityVerified: false }).success).toBe(false);
    expect(directOnboardingSchema.safeParse({ ...input, temporaryPassword: "short" }).success).toBe(false);
  });

  it("denies ordinary staff before account creation", async () => {
    const c = client("consultant");
    await expect(run(c.supabase)).rejects.toThrow("Owner or Admin");
    expect(admin.createUser).not.toHaveBeenCalled();
  });

  it("adds an existing confirmed account without changing its password", async () => {
    const c = client();
    await expect(run(c.supabase)).resolves.toEqual({ membershipId: "membership-1", status: "attached" });
    expect(admin.createUser).not.toHaveBeenCalled();
    expect(c.rpc).toHaveBeenCalledWith("direct_onboard_team_member", { _dealership_id: dealershipId, _email: input.email, _role: "consultant" });
  });

  it("creates a confirmed account, assigns the store role and never returns the password", async () => {
    const c = client("owner", [null, "membership-new"]);
    admin.createUser.mockResolvedValue({ data: { user: { id: "new-user-id" } }, error: null });
    const result = await run(c.supabase);
    expect(result).toEqual({ membershipId: "membership-new", status: "created" });
    expect(admin.createUser).toHaveBeenCalledWith({ email: input.email, password: input.temporaryPassword, email_confirm: true, user_metadata: { full_name: input.fullName } });
    expect(JSON.stringify(result)).not.toContain(input.temporaryPassword);
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });

  it("rolls back only the newly created account when store access cannot be granted", async () => {
    const c = client("owner", [null, null]);
    admin.createUser.mockResolvedValue({ data: { user: { id: "new-user-id" } }, error: null });
    admin.deleteUser.mockResolvedValue({ error: null });
    await expect(run(c.supabase)).rejects.toThrow("No dealership access was granted");
    expect(admin.deleteUser).toHaveBeenCalledWith("new-user-id");
  });
});
