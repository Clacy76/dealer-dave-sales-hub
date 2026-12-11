import { emailInvitation } from "@/lib/team/invite-email.functions";
import { isDealerManager, isDealerOwner } from "@/lib/team/roles";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowUpRight, Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { invitationsQuery, teamQuery } from "@/lib/queries";
import { ROLE_LABELS, type DealershipRole } from "@/lib/modules";
import { inviteLink } from "@/lib/team/invite-link";
import { DirectTeamOnboarding } from "@/components/team/DirectTeamOnboarding";

/** Assistant-guided onboarding. Writes go through the same RLS-guarded invitation insert as the Sales Team page. */
export function TeamOnboardingPanel({ dealershipId, roles }: { dealershipId: string; roles: string[] }) {
  const canInvite = isDealerManager(roles);
  const isOwner = isDealerOwner(roles);
  const qc = useQueryClient();
  const team = useQuery(teamQuery(dealershipId));
  const invites = useQuery({ ...invitationsQuery(dealershipId), enabled: canInvite });
  const [email, setEmail] = useState(""); const [role, setRole] = useState<DealershipRole>("consultant");
  const [busy, setBusy] = useState(false); const [created, setCreated] = useState<string | null>(null);
  if (!canInvite) return <p className="text-sm">Only the dealership Owner or Admin can add teammates. Ask them to invite you from Sales Team.</p>;
  const pending = (invites.data ?? []).filter(i => !i.accepted_at && new Date(i.expires_at) > new Date());
  async function create(e: React.FormEvent) {
    e.preventDefault();
    const { data: u } = await supabase.auth.getUser(); if (!u.user) return;
    const clean = email.trim().toLowerCase();
    const existing = pending.find(i => i.email.toLowerCase() === clean);
    if (existing) {
      setCreated(existing.source === "direct_email_code" ? "Email-code setup is already pending. Use in-person setup below to finish with them present." : `Existing invitation: ${inviteLink(existing.token)}. Use in-person setup below if they are with you.`);
      toast.message("Invitation already saved. You can finish in-person setup below.");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.from("invitations").insert({ dealership_id: dealershipId, email: clean, role, invited_by: u.user.id }).select("id, token").single();
    setBusy(false);
    if (error || !data) { toast.error(error?.message ?? "Invitation failed."); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: u.user.id, action: "invitation.created", entity: "invitation", details: { role, source: "assistant" } });
    const link = inviteLink(data.token); setCreated(link);
    void emailInvitation({ data: { invitationId: data.id } }).then(r => r.ok ? toast.success("Invitation emailed") : toast.warning(r.message)).catch(() => toast.warning("The email couldn't be sent. Copy the link for now."));
    await navigator.clipboard.writeText(link).catch(() => {});
    toast.success("Invitation created. Link copied."); setEmail("");
    void qc.invalidateQueries({ queryKey: ["invitations", dealershipId] });
  }
  return <div className="space-y-3">
    <ol className="list-decimal space-y-1 pl-5 text-sm">
      <li>Enter the salesperson's work email and pick a role.</li>
      <li>Creating the invitation also attempts to email it. If sending fails, copy the link or retry from Sales Team.</li>
      <li>They tap the link, sign in to their existing account or create a new one, then accept. If they are with you, use in-person setup below instead—even if a link was already sent.</li>
    </ol>
    <form onSubmit={create} className="flex flex-wrap items-end gap-2">
      <Input aria-label="Teammate email" type="email" required maxLength={255} placeholder="salesperson@dealership.com" value={email} onChange={e => setEmail(e.target.value)} className="min-w-48 flex-1"/>
      <select aria-label="Role" value={role} onChange={e => setRole(e.target.value as DealershipRole)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
        {(Object.keys(ROLE_LABELS) as DealershipRole[]).filter(r => isOwner || !isDealerOwner([r])).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
      </select>
      <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create invite"}</Button>
    </form>
    {created && <p role="status" className="break-all rounded-md border p-2 text-xs">Copied: {created}</p>}
    <p className="text-sm">Active team: <strong>{team.data?.filter(m => m.active).length ?? "…"}</strong> · Waiting to join: <strong>{pending.length}</strong></p>
    {pending.map(i => <div key={i.id} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate">{i.email} · {ROLE_LABELS[i.role]}</span>{i.source === "direct_email_code" ? <span className="text-xs text-muted-foreground">Email code pending</span> : <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(inviteLink(i.token)).then(() => toast.success("Link copied"))}><Copy className="size-4"/>Copy link</Button>}</div>)}
    <Button asChild variant="outline" size="sm"><Link to="/d/$dealershipId/team" params={{ dealershipId }}>Open Sales Team<ArrowUpRight className="size-4"/></Link></Button>
    <DirectTeamOnboarding dealershipId={dealershipId} roles={roles} onComplete={() => {
      void qc.invalidateQueries({ queryKey: ["team", dealershipId] });
      void qc.invalidateQueries({ queryKey: ["memberships"] });
      void qc.invalidateQueries({ queryKey: ["invitations", dealershipId] });
    }} />
  </div>;
}
