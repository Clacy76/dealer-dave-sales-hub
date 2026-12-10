import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { commitRoster, rosterRowSchema } from "./roster";
import { isDealerManager } from "./roles";

export const importRoster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ dealershipId: z.string().uuid(), rows: z.array(rosterRowSchema).min(1).max(500), sourceFile: z.string().max(200), createInvites: z.boolean(), sendEmails: z.boolean() }).refine(d => !d.sendEmails || d.createInvites, "Create invitations before sending emails").parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const [membership, active] = await Promise.all([
      supabase.from("memberships").select("role").eq("dealership_id", data.dealershipId).eq("user_id", userId).eq("active", true),
      supabase.rpc("dealership_is_active", { _dealership_id: data.dealershipId }),
    ]);
    if (membership.error || active.error || active.data !== true || !isDealerManager((membership.data ?? []).map(m => m.role))) throw new Error("An active dealership owner or store admin must confirm this import.");
    return commitRoster(data.rows, data.createInvites, data.sendEmails, {
      async save(row) {
        const result = await supabase.rpc("import_team_roster", { _dealership_id: data.dealershipId, _rows: [{ full_name: row.full_name, email: row.email, phone: row.phone, role: row.role }], _source_file: data.sourceFile });
        if (result.error) throw result.error;
        const summary = z.object({ imported: z.number(), errors: z.array(z.unknown()) }).parse(result.data);
        if (summary.errors.length) throw new Error("Row rejected");
        const existing = await supabase.from("team_roster_entries").select("id,status,role,invitation_id").eq("dealership_id", data.dealershipId).eq("email", row.email).maybeSingle();
        if (existing.error) throw existing.error;
        return existing.data ? { ...existing.data, imported: summary.imported === 1 } : null;
      },
      async details(id, row) {
        // Existing audit metadata is the durable job-title home; job titles never become permission roles.
        const prior = await supabase.from("audit_events").select("id").eq("dealership_id", data.dealershipId).eq("entity_id", id).eq("action", "team.roster_details").limit(1);
        if (prior.error) throw prior.error;
        if (prior.data.length) return;
        const result = await supabase.from("audit_events").insert({ dealership_id: data.dealershipId, actor_id: userId, action: "team.roster_details", entity: "team_roster", entity_id: id, details: { job_title: row.job_title, source_file: data.sourceFile } });
        if (result.error) throw result.error;
      },
      async invite(id) {
        const result = await supabase.rpc("roster_create_invitations", { _dealership_id: data.dealershipId, _entry_ids: [id] });
        if (result.error) throw result.error;
        const summary = z.object({ created: z.number() }).parse(result.data);
        if (summary.created !== 1) return null;
        const entry = await supabase.from("team_roster_entries").select("invitation_id").eq("dealership_id", data.dealershipId).eq("id", id).single();
        if (entry.error) throw entry.error;
        return entry.data.invitation_id;
      },
      async email(id) {
        const { sendRosterInvitation } = await import("./roster-email.server");
        return sendRosterInvitation(supabase, userId, data.dealershipId, id);
      },
    });
  });