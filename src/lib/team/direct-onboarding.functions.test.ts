import { beforeEach, describe, expect, it, vi } from "vitest";

const admin = vi.hoisted(() => ({ createUser: vi.fn(), deleteUser: vi.fn(), signInWithOtp: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { auth: { admin, signInWithOtp: admin.signInWithOtp } } }));

import { directOnboardTeamMember } from "./direct-onboarding.functions";
import { directOnboardingSchema } from "./direct-onboarding";

const dealershipId = "00000000-0000-4000-8000-000000000001";
const input = { dealershipId, fullName: "Synthetic Salesperson", email: "sales@example.test", role: "consultant", identityVerified: true };
function client(role = "owner", ids: Array<string | null> = ["membership-1"]) {
  const rpc = vi.fn(async (name: string) => {
    if (name === "dealership_is_active") return { data: true, error: null };
    return { data: ids.length ? ids.shift() : null, error: null };
  });
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) chain[method] = () => chain;
  chain['then'] = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [{ role }], error: null }).then(resolve);
  const supabase = { rpc, from: vi.fn(() => chain) };
  return { supabase, rpc };
}
const run = (supabase: unknown) => (directOnboardTeamMember as unknown as (args: unknown) => Promise<Record<string, string>>)({ data: input, context: { supabase, userId: "owner-id" } });

beforeEach(() => {
  admin.createUser.mockReset(); admin.deleteUser.mockReset(); admin.signInWithOtp.mockReset();
  admin.signInWithOtp.mockResolvedValue({ error: null });
});

describe("direct salesperson onboarding with email code", () => {
  it("requires verified identity and a non-owner role, but no password", () => {
    expect(directOnboardingSchema.safeParse({ ...input, role: "owner" }).success).toBe(false);
    expect(directOnboardingSchema.safeParse({ ...input, identityVerified: false }).success).toBe(false);
    expect(directOnboardingSchema.safeParse(input).success).toBe(true);
    expect(directOnboardingSchema.parse(input)).not.toHaveProperty("temporaryPassword");
  });

  it("denies ordinary staff before account creation or email", async () => {
    const c = client("consultant");
    await expect(run(c.supabase)).rejects.toThrow("Owner or Admin");
    expect(admin.createUser).not.toHaveBeenCalled();
    expect(admin.signInWithOtp).not.toHaveBeenCalled();
  });

  it("adds an existing confirmed account without changing sign-in or sending a code", async () => {
    const c = client();
    await expect(run(c.supabase)).resolves.toEqual({ membershipId: "membership-1", status: "attached" });
    expect(admin.createUser).not.toHaveBeenCalled();
    expect(admin.signInWithOtp).not.toHaveBeenCalled();
  });

  it("creates an unconfirmed account, saves pending access and emails a code", async () => {
    const c = client("owner", [null, "invitation-new"]);
    admin.createUser.mockResolvedValue({ data: { user: { id: "new-user-id" } }, error: null });
    await expect(run(c.supabase)).resolves.toEqual({ invitationId: "invitation-new", status: "code_sent" });
    expect(admin.createUser).toHaveBeenCalledWith({ email: input.email, email_confirm: false, user_metadata: { full_name: input.fullName } });
    expect(admin.signInWithOtp).toHaveBeenCalledWith({ email: input.email, options: { shouldCreateUser: false } });
    expect(c.rpc).toHaveBeenCalledWith("prepare_direct_onboarding", { _dealership_id: dealershipId, _email: input.email, _role: "consultant" });
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });

  it("keeps access pending when email delivery fails so the manager can resend", async () => {
    const c = client("owner", [null, "invitation-new"]);
    admin.createUser.mockResolvedValue({ data: { user: { id: "new-user-id" } }, error: null });
    admin.signInWithOtp.mockResolvedValue({ error: { message: "mail unavailable" } });
    await expect(run(c.supabase)).resolves.toEqual({ invitationId: "invitation-new", status: "code_pending" });
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });

  it("rolls back only a newly created account when pending access cannot be saved", async () => {
    const c = client("owner", [null, null]);
    admin.createUser.mockResolvedValue({ data: { user: { id: "new-user-id" } }, error: null });
    admin.deleteUser.mockResolvedValue({ error: null });
    await expect(run(c.supabase)).rejects.toThrow("No dealership access was granted");
    expect(admin.deleteUser).toHaveBeenCalledWith("new-user-id");
    expect(admin.signInWithOtp).not.toHaveBeenCalled();
  });
});
