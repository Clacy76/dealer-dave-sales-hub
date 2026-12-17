import { beforeEach, describe, expect, it, vi } from "vitest";

const admin = vi.hoisted(() => ({ createUser: vi.fn(), updateUserById: vi.fn(), deleteUser: vi.fn(), signInWithOtp: vi.fn(), rpc: vi.fn(), insert: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { auth: { admin, signInWithOtp: admin.signInWithOtp }, rpc: admin.rpc, from: () => ({ insert: admin.insert }) } }));

import { createTeamAccountInPerson, directOnboardTeamMember } from "./direct-onboarding.functions";
import { directOnboardingSchema, inPersonAccountSchema } from "./direct-onboarding";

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
const runInPerson = (supabase: unknown) => (createTeamAccountInPerson as unknown as (args: unknown) => Promise<Record<string, string>>)({ data: { ...input, password: "SyntheticCheck123!" }, context: { supabase, userId: "owner-id" } });

beforeEach(() => {
  admin.createUser.mockReset(); admin.deleteUser.mockReset(); admin.signInWithOtp.mockReset();
  admin.updateUserById.mockReset(); admin.rpc.mockReset(); admin.insert.mockReset();
  admin.insert.mockResolvedValue({ error: null });
  admin.signInWithOtp.mockResolvedValue({ error: null });
});

describe("in-person account setup", () => {
  it("finishes a previously invited unfinished account without an email or duplicate account", async () => {
    const c = client("owner", [null, "membership-1"]);
    admin.createUser.mockResolvedValue({ data: { user: null }, error: { message: "A user with this email address has already been registered" } });
    admin.rpc.mockResolvedValue({ data: "unfinished-user", error: null });
    admin.updateUserById.mockResolvedValue({ error: null });
    await expect(runInPerson(c.supabase)).resolves.toEqual({ status: "created" });
    expect(admin.rpc).toHaveBeenCalledWith("team_unfinished_account_for_setup", { _dealership_id: dealershipId, _email: input.email });
    expect(admin.updateUserById).toHaveBeenCalledWith("unfinished-user", { password: "SyntheticCheck123!", email_confirm: true, user_metadata: { full_name: input.fullName } });
    expect(c.rpc).toHaveBeenCalledTimes(3);
    expect(admin.signInWithOtp).not.toHaveBeenCalled();
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });

  it("never looks up an unfinished account without naming the manager's own dealership", async () => {
    const c = client("owner", [null]);
    admin.createUser.mockResolvedValue({ data: { user: null }, error: { message: "Email already registered" } });
    admin.rpc.mockResolvedValue({ data: null, error: null });
    await expect(runInPerson(c.supabase)).rejects.toThrow("cannot change");
    expect(admin.rpc).toHaveBeenCalledTimes(1);
    expect(admin.rpc).not.toHaveBeenCalledWith("auth_user_id_for_unconfirmed_email", expect.anything());
    expect(admin.updateUserById).not.toHaveBeenCalled();
  });

  it("does not reset a confirmed account when the unfinished-account lookup returns nothing", async () => {
    const c = client("owner", [null]);
    admin.createUser.mockResolvedValue({ data: { user: null }, error: { message: "Email already registered" } });
    admin.rpc.mockResolvedValue({ data: null, error: null });
    await expect(runInPerson(c.supabase)).rejects.toThrow("own password");
    expect(admin.updateUserById).not.toHaveBeenCalled();
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });
  it("requires identity confirmation, a non-owner role and a ten-character starting password", () => {
    const data = { ...input, password: "SyntheticCheck123!" };
    expect(inPersonAccountSchema.safeParse(data).success).toBe(true);
    expect(inPersonAccountSchema.safeParse({ ...data, password: "short" }).success).toBe(false);
    expect(inPersonAccountSchema.safeParse({ ...data, identityVerified: false }).success).toBe(false);
    expect(inPersonAccountSchema.safeParse({ ...data, role: "owner" }).success).toBe(false);
  });

  it("denies staff before privileged account creation", async () => {
    await expect(runInPerson(client("consultant").supabase)).rejects.toThrow("Owner or Admin");
    expect(admin.createUser).not.toHaveBeenCalled();
  });

  it("preserves an existing confirmed account instead of applying the entered password", async () => {
    await expect(runInPerson(client().supabase)).resolves.toEqual({ status: "attached" });
    expect(admin.createUser).not.toHaveBeenCalled();
  });

  it("treats the authorized duplicate-role result as complete in both entry paths", async () => {
    for (const entry of [run, runInPerson]) {
      const c = client();
      c.rpc.mockImplementation(async (name: string) => name === "dealership_is_active"
        ? { data: true, error: null }
        : { data: null, error: { message: "This person already has that active role" } } as never);
      await expect(entry(c.supabase)).resolves.toEqual({ status: entry === run ? "already_attached" : "attached" });
    }
    expect(admin.createUser).not.toHaveBeenCalled();
    expect(admin.signInWithOtp).not.toHaveBeenCalled();
  });

  it("never treats self-change or authorization errors as a successful retry", async () => {
    const c = client();
    c.rpc.mockImplementation(async (name: string) => name === "dealership_is_active"
      ? { data: true, error: null }
      : { data: null, error: { message: "You cannot change your own access" } } as never);
    await expect(runInPerson(c.supabase)).rejects.toThrow("You cannot change your own access");
    expect(admin.createUser).not.toHaveBeenCalled();
  });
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
