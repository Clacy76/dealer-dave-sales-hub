import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { directOnboardingSchema, inPersonAccountSchema } from "./direct-onboarding";
import { isDealerManager } from "./roles";

export type DirectOnboardingResult =
  | { membershipId: string; status: "attached" }
  | { status: "already_attached" }
  | { invitationId: string; status: "code_sent" | "code_pending" };

export const directOnboardTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => directOnboardingSchema.parse(input))
  .handler(async ({ data, context }): Promise<DirectOnboardingResult> => {
    const { supabase, userId } = context;
    const [membership, active] = await Promise.all([
      supabase.from("memberships").select("role").eq("dealership_id", data.dealershipId).eq("user_id", userId).eq("active", true),
      supabase.rpc("dealership_is_active", { _dealership_id: data.dealershipId }),
    ]);
    if (membership.error || active.error || active.data !== true || !isDealerManager((membership.data ?? []).map(m => m.role))) {
      throw new Error("An active dealership Owner or Admin must confirm direct onboarding.");
    }

    // A confirmed existing account keeps its current sign-in and password.
    const existing = await supabase.rpc("direct_onboard_team_member", {
      _dealership_id: data.dealershipId,
      _email: data.email,
      _role: data.role,
    });
    // The RPC checks caller, target identity and protected access before this exact
    // duplicate-role outcome. Retrying an already completed setup is not a failure.
    if (existing.error?.message === "This person already has that active role") return { status: "already_attached" };
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data) return { membershipId: existing.data, status: "attached" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let createdUserId: string | null = null;
    const created = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      email_confirm: false,
      user_metadata: { full_name: data.fullName },
    });
    if (created.data.user && !created.error) createdUserId = created.data.user.id;
    else if (!created.error || !/already|registered|exists/i.test(created.error.message)) {
      throw new Error("The account could not be prepared for email-code sign-in. Check the address and retry.");
    }

    // Access remains pending until the emailed code confirms this exact account.
    const prepared = await supabase.rpc("prepare_direct_onboarding", {
      _dealership_id: data.dealershipId,
      _email: data.email,
      _role: data.role,
    });
    if (prepared.error || !prepared.data) {
      if (createdUserId) await supabaseAdmin.auth.admin.deleteUser(createdUserId).catch(() => undefined);
      throw new Error("Direct onboarding could not be prepared. No dealership access was granted.");
    }

    const sent = await supabaseAdmin.auth.signInWithOtp({
      email: data.email,
      options: { shouldCreateUser: false },
    });
    if (sent.error) return { invitationId: prepared.data, status: "code_pending" };
    return { invitationId: prepared.data, status: "code_sent" };
  });

export const sendDirectOnboardingCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ dealershipId: z.string().uuid(), invitationId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const [membership, active, invitation] = await Promise.all([
      supabase.from("memberships").select("role").eq("dealership_id", data.dealershipId).eq("user_id", userId).eq("active", true),
      supabase.rpc("dealership_is_active", { _dealership_id: data.dealershipId }),
      supabase.from("invitations").select("id,email").eq("id", data.invitationId).eq("dealership_id", data.dealershipId).eq("source", "direct_email_code").is("accepted_at", null).gt("expires_at", new Date().toISOString()).maybeSingle(),
    ]);
    if (membership.error || active.error || invitation.error || active.data !== true || !isDealerManager((membership.data ?? []).map(m => m.role)) || !invitation.data) {
      throw new Error("An active dealership Owner or Admin must resend an available onboarding code.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const sent = await supabaseAdmin.auth.signInWithOtp({ email: invitation.data.email, options: { shouldCreateUser: false } });
    if (sent.error) throw new Error("The email code could not be sent. Check the email setup and retry.");
    return { ok: true as const };
  });

/**
 * In-person account setup: an active store manager creates the account with a starting
 * password while the person is present, so no email link or code is needed.
 * Never changes the password of an already-confirmed account (that account is attached as-is).
 */
export const createTeamAccountInPerson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inPersonAccountSchema.parse(input))
  .handler(async ({ data, context }): Promise<{ status: "created" | "attached" }> => {
    const { supabase, userId } = context;
    const [membership, active] = await Promise.all([
      supabase.from("memberships").select("role").eq("dealership_id", data.dealershipId).eq("user_id", userId).eq("active", true),
      supabase.rpc("dealership_is_active", { _dealership_id: data.dealershipId }),
    ]);
    if (membership.error || active.error || active.data !== true || !isDealerManager((membership.data ?? []).map(m => m.role))) {
      throw new Error("An active dealership Owner or Admin must set up this account.");
    }

    const existing = await supabase.rpc("direct_onboard_team_member", { _dealership_id: data.dealershipId, _email: data.email, _role: data.role });
    if (existing.error?.message === "This person already has that active role") return { status: "attached" };
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data) return { status: "attached" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let createdUserId: string | null = null;
    const created = await supabaseAdmin.auth.admin.createUser({
      email: data.email, password: data.password, email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (created.data.user && !created.error) {
      createdUserId = created.data.user.id;
    } else if (created.error && /already|registered|exists/i.test(created.error.message)) {
      // An unfinished sign-up (email never confirmed): finish it in person.
      // Only an unfinished sign-up invited to this dealership, with no access or invitations
      // anywhere else, may be finished here; the database decides, not this caller.
      const { data: found } = await supabaseAdmin.rpc("team_unfinished_account_for_setup", { _dealership_id: data.dealershipId, _email: data.email });
      const pendingId = typeof found === "string" ? found : null;
      if (!pendingId) throw new Error("That email already has an account this setup cannot change. Ask them to sign in with their own password or use Forgot password. If they never finished signing up, use the email-code setup so they confirm it themselves.");
      const upd = await supabaseAdmin.auth.admin.updateUserById(pendingId, { password: data.password, email_confirm: true, user_metadata: { full_name: data.fullName } });
      if (upd.error) throw new Error("The unfinished account could not be completed. Retry.");
    } else {
      throw new Error("The account could not be created. Check the email and retry.");
    }

    const attached = await supabase.rpc("direct_onboard_team_member", { _dealership_id: data.dealershipId, _email: data.email, _role: data.role });
    if (attached.error || !attached.data) {
      if (createdUserId) await supabaseAdmin.auth.admin.deleteUser(createdUserId).catch(() => undefined);
      throw new Error("The account was not added to the dealership. No access was granted.");
    }
    await supabaseAdmin.from("audit_events").insert({
      dealership_id: data.dealershipId, actor_id: userId, action: "team.in_person_account_created",
      entity: "membership", entity_id: attached.data, details: { email: data.email, role: data.role },
    });
    return { status: "created" };
  });
