import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ reset: vi.fn(), insert: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/auth/password-reset.server", () => ({ sendStaffPasswordReset: sent.reset }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ insert: sent.insert }) } }));

import { sendAdminPasswordReset } from "./admin-reset.functions";

const target = "00000000-0000-4000-8000-0000000000aa";
const call = (rpcResult: unknown, userId = target) => (sendAdminPasswordReset as unknown as (a: unknown) => Promise<{ ok: boolean; error?: string; email?: string }>)({
  data: { userId }, context: { userId: "actor", supabase: { rpc: vi.fn(async () => rpcResult) } },
});

beforeEach(() => { sent.reset.mockReset(); sent.insert.mockReset(); sent.insert.mockResolvedValue({ error: null }); });

describe("administrator password reset email", () => {
  it("sends nothing when the database refuses the caller (not an administrator, or no two-step verification)", async () => {
    const result = await call({ data: null, error: { message: "Two-step verification required for platform administration" } });
    expect(result.ok).toBe(false);
    expect(sent.reset).not.toHaveBeenCalled();
    expect(sent.insert).not.toHaveBeenCalled();
  });

  it("sends nothing for someone who is not a current administrator", async () => {
    const result = await call({ data: [{ user_id: "someone-else", email: "other@example.test" }], error: null });
    expect(result).toEqual({ ok: false, error: "That person is not a current administrator." });
    expect(sent.reset).not.toHaveBeenCalled();
  });

  it("sends the link to the administrator's own listed email, back to the live site, and records it", async () => {
    const result = await call({ data: [{ user_id: target, email: "admin@example.test" }], error: null });
    expect(result).toEqual({ ok: true, email: "admin@example.test" });
    expect(sent.reset).toHaveBeenCalledWith("admin@example.test", undefined, undefined);
    expect(sent.insert).toHaveBeenCalledWith({ actor_id: "actor", action: "password_reset_sent", target_user_id: target, target_email: "admin@example.test" });
  });
});
