import { emailInvitation } from "@/lib/team/invite-email.functions";
import { isDealerManager, isDealerOwner } from "@/lib/team/roles";
import { pendingEmailInvitations, sendPendingInvitationEmails } from "@/lib/team/pending-invitation-email";
import { RosterImport } from "@/components/team/RosterImport";
import { DirectTeamOnboarding } from "@/components/team/DirectTeamOnboarding";
import { TeamRoleEditor } from "@/components/team/TeamRoleEditor";
import { DeleteTeamProfile } from "@/components/team/DeleteTeamProfile";
import { removeTeamProfile } from "@/lib/team/removal.functions";
import { removePendingInvitation } from "@/lib/team/remove-invitation";
import { saveInvitationRole } from "@/lib/team/invitation-role.functions";
import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { sendDirectOnboardingCode } from "@/lib/team/direct-onboarding.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { invitationsQuery, teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { inviteLink } from "@/lib/team/invite-link";
import { ROLE_LABELS, isManager, type DealershipRole } from "@/lib/modules";
import {assignableTeamRoles,canManageTeamMember,canRemoveTeamProfile} from '@/lib/team/access';

export const Route = createFileRoute("/_authenticated/d/$dealershipId/team")({
  head: () => pageMeta("Sales Team — DealerIQ Sales Hub", "Manage dealership team access and invitation links."),
  component: Team,
});

function Team() {
  const { dealershipId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const sendCode = useServerFn(sendDirectOnboardingCode);
  const sendInvite = useServerFn(emailInvitation);
  const saveInviteRole = useServerFn(saveInvitationRole);
  const removeProfile = useServerFn(removeTeamProfile);
  const removal = useMutation({
    mutationFn: removeProfile,
    onSuccess: async result => {
      await qc.invalidateQueries({ predicate: query => query.queryKey.includes(dealershipId) || query.queryKey[0] === "memberships" });
      toast.success(result.alreadyRemoved ? "This profile was already removed." : `Profile deleted from this team. ${result.clients} clients kept in the unassigned pool. Conversations and history are preserved.`);
    },
  });
  const team = useQuery(teamQuery(dealershipId));
  const canInvite = isManager(roles);
  const isOwner = isDealerOwner(roles);
  const invites = useQuery({ ...invitationsQuery(dealershipId), enabled: canInvite });
  const [busy, setBusy] = useState(false);
  const [memberBusy, setMemberBusy] = useState<string | null>(null);
  const [invitationBusy, setInvitationBusy] = useState<string | null>(null);
  const [emailResults, setEmailResults] = useState<{email:string;ok:boolean;message:string}[]>([]);
  const [setup, setSetup] = useState<{ email: string; role: DealershipRole; revision: number }>({ email: "", role: "consultant", revision: 0 });
  const pendingEmails = pendingEmailInvitations(invites.data ?? [], Date.now());

  const link = (token: string) => inviteLink(token);

  async function invite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    const { data, error } = await supabase
      .from("invitations")
      .insert({ dealership_id: dealershipId, email: String(f.get("email")).trim().toLowerCase(), role: f.get("role") as DealershipRole, invited_by: user.id })
      .select("id, token")
      .single();
    if (error) { setBusy(false); toast.error(error.message); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: user.id, action: "invitation.created", entity: "invitation", details: { role: String(f.get("role")) } });
    await navigator.clipboard.writeText(link(data.token)).catch(() => {});
    const sent = await sendInvite({ data: { invitationId: data.id } }).catch(() => ({ ok: false as const, message: "The email couldn't be sent." }));
    setBusy(false);
    if (sent.ok) toast.success("Invitation emailed. The link is also copied in case you want to text it.");
    else toast.warning(`Invitation created and link copied. ${sent.message}`);
    form.reset();
    qc.invalidateQueries({ queryKey: ["invitations", dealershipId] });
  }

  // RPC independently enforces store scope, protected owners, no self-change and audit history.
  async function changeMember(m: { id: string; role: DealershipRole; active: boolean; profile?: { full_name: string | null; email: string | null } | null | undefined }, role: DealershipRole, active: boolean): Promise<boolean> {
    const who = m.profile?.full_name || m.profile?.email || "this team member";
    const what = !active ? `Remove ${who}'s access? Their history is kept.` : !m.active ? `Restore ${who}'s access as ${ROLE_LABELS[role]}?` : `Change ${who} from ${ROLE_LABELS[m.role]} to ${ROLE_LABELS[role]}?`;
    if (!window.confirm(what)) { qc.invalidateQueries({ queryKey: ["team", dealershipId] }); return false; }
    setMemberBusy(m.id);
    const { error } = await supabase.rpc("update_dealership_team_member", { _dealership_id: dealershipId, _membership_id: m.id, _role: role, _active: active });
    setMemberBusy(null);
    if (error) { toast.error(error.message); qc.invalidateQueries({ queryKey: ["team", dealershipId] }); return false; }
    toast.success(!active ? "Access removed. History is preserved." : !m.active ? "Access restored." : `Now ${ROLE_LABELS[role]}.`);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["team", dealershipId] }),
      qc.invalidateQueries({ queryKey: ["memberships"] }),
      qc.invalidateQueries({ queryKey: ["dealership-cards", dealershipId] }),
    ]);
    return true;
  }

  async function resendCode(invitationId: string) {
    setBusy(true);
    try {
      await sendCode({ data: { dealershipId, invitationId } });
      toast.success("A new six-digit sign-in code was emailed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The email code could not be sent.");
    } finally { setBusy(false); }
  }

  async function changeInvitationRole(invitation: { id: string; email: string; role: DealershipRole }, role: DealershipRole): Promise<boolean> {
    if (isDealerOwner([role]) || !window.confirm(`Change ${invitation.email}'s pending invitation from ${ROLE_LABELS[invitation.role]} to ${ROLE_LABELS[role]}? No email will be sent.`)) return false;
    setInvitationBusy(invitation.id);
    try {
      await saveInviteRole({ data: { dealershipId, invitationId: invitation.id, currentRole: invitation.role, role } });
      await qc.invalidateQueries({ queryKey: ["invitations", dealershipId] });
      toast.success("Invitation role saved. No email was sent.");
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The invitation role could not be saved.");
      await qc.invalidateQueries({ queryKey: ["invitations", dealershipId] });
      return false;
    } finally { setInvitationBusy(null); }
  }

  async function sendPendingEmails() {
    const available = pendingEmailInvitations(invites.data ?? [], Date.now());
    if (!available.length || !window.confirm(`Send invitation emails to ${available.length} pending employees? This may resend a prior email. No roles, passwords or accepted invitations will be changed.`)) return;
    setBusy(true); setEmailResults([]);
    try {
      const outcomes = await sendPendingInvitationEmails(available, id => sendInvite({data:{invitationId:id,resend:true}}));
      setEmailResults(outcomes);
      const sent = outcomes.filter(r=>r.ok).length;
      if (sent === outcomes.length) toast.success(`${sent} invitation emails sent. Employee acceptance is still pending.`);
      else toast.warning(`${sent} sent · ${outcomes.length-sent} not sent. See each result below.`);
    } finally { setBusy(false); }
  }

  async function revoke(id: string, email: string) {
    if (!window.confirm(`Remove the pending invitation for ${email}? Their login and any client history are not deleted.`)) return;
    try { await removePendingInvitation(dealershipId, id); }
    catch (error) { toast.error(error instanceof Error ? error.message : "The invitation could not be removed."); return; }
    qc.invalidateQueries({ queryKey: ["invitations", dealershipId] });
  }

  return (
    <>
      <PageHeader title="Sales Team" description="Who can access this dealership, and in what role." />
      <div className="mb-4"><Button variant="outline" asChild><Link to="/d/$dealershipId/profile" params={{ dealershipId }} hash="team-lanyards">Create lanyard</Link></Button></div>
      {canInvite && <p className="mb-4 text-sm text-muted-foreground">Sales Consultants work leads; Inventory / Printing handles stock and stickers; Admin runs store operations and manages non-owner staff. Owner retains ownership and owner-only controls. Store permissions never grant platform Super Admin access. Job titles are separate from app permissions.</p>}

      {canInvite && <RosterImport key={dealershipId} dealershipId={dealershipId} />}

      {canInvite && (
        <form onSubmit={invite} className="mb-8 flex flex-wrap items-end gap-3 rounded-lg border bg-card p-5 shadow-card">
          <div className="min-w-56 flex-1 space-y-1.5">
            <Label htmlFor="email">Invite by email</Label>
            <Input id="email" name="email" type="email" required placeholder="consultant@dealership.com" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="role">Role</Label>
            <select id="role" name="role" defaultValue="consultant" className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              {(Object.keys(ROLE_LABELS) as DealershipRole[])
                .filter((r) => isOwner || !isDealerOwner([r]))
                .map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
            </select>
          </div>
          <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create invitation"}</Button>
        </form>
      )}

      {canInvite && <DirectTeamOnboarding key={setup.revision} initialEmail={setup.email} initialRole={setup.role} dealershipId={dealershipId} roles={roles} onComplete={() => {
        qc.invalidateQueries({ queryKey: ["team", dealershipId] });
        qc.invalidateQueries({ queryKey: ["memberships"] });
        qc.invalidateQueries({ queryKey: ["invitations", dealershipId] });
      }} />}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted text-left text-muted-foreground">
            <tr><th className="p-3">Name</th><th className="p-3">Role</th><th className="p-3">Status</th>{canInvite && <th className="p-3" />}</tr>
          </thead>
          <tbody>
            {team.isLoading && <tr><td className="p-3 text-muted-foreground" colSpan={4}>Loading…</td></tr>}
            {team.data?.map((m) => (
              <tr key={m.id} className="border-b last:border-0">
                <td className="p-3"><div className="font-medium">{m.profile?.full_name ?? "—"}</div><div className="text-muted-foreground">{m.profile?.email}</div></td>
                <td className="p-3">{canManageTeamMember(roles,user.id,m)&&!(isDealerManager(roles)&&!isOwner&&team.data?.some(o=>o.user_id===m.user_id&&isDealerOwner([o.role]))) ? (
                  <TeamRoleEditor
                    email={m.profile?.email ?? "team member"}
                    currentRole={m.role}
                    options={assignableTeamRoles(roles)}
                    busy={memberBusy !== null}
                    onSave={role => changeMember(m, role, m.active)}
                  />
                ) : ROLE_LABELS[m.role]}</td>
                <td className="p-3">{m.active ? <Badge className="bg-success text-success-foreground">Active</Badge> : <Badge variant="secondary">Deactivated</Badge>}</td>
                {canInvite && (
                  <td className="p-3 text-right">
                    {canRemoveTeamProfile(roles, user.id, m.user_id, team.data ?? []) && <DeleteTeamProfile
                      name={m.profile?.full_name || m.profile?.email || "this team member"}
                      busy={removal.isPending || memberBusy !== null}
                      onDelete={() => removal.mutateAsync({ data: { dealershipId, userId: m.user_id, confirmed: true } })}
                    />}
                    {canManageTeamMember(roles,user.id,m)&&!(isDealerManager(roles)&&!isOwner&&team.data?.some(o=>o.user_id===m.user_id&&isDealerOwner([o.role]))) && (
                      <Button size="sm" variant="ghost" onClick={() => changeMember(m, m.role, !m.active)}>{m.active ? "Deactivate" : "Reactivate"}</Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canInvite && (invites.data?.length ?? 0) > 0 && (
        <>
          <div className="mt-10 mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Invitations</h2><Button variant="outline" disabled={busy||invitationBusy!==null||!pendingEmails.length} onClick={()=>void sendPendingEmails()}>{busy?'Sending…':`Send pending invitation emails (${pendingEmails.length})`}</Button></div>
          <p className="mb-3 text-sm text-muted-foreground">People who have not completed setup appear here, not in the team list above. Remove invitation cancels pending setup only; it does not delete a login, clients or history.</p>
          {emailResults.length>0&&<section aria-label="Invitation email results" className="mb-4 rounded-md border p-4" role="status"><h3 className="font-semibold">Email results</h3><ul className="mt-2 space-y-2 text-sm">{emailResults.map((result,i)=><li key={`${result.email}-${i}`} className={result.ok?'text-foreground':'text-destructive'}>{result.email} · {result.message}</li>)}</ul></section>}
          <ul className="divide-y rounded-lg border bg-card">
            {invites.data?.map((i) => {
              const expired = new Date(i.expires_at) < new Date();
              const direct = i.source === "direct_email_code";
              return (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <div><span className="font-medium">{i.email}</span> <span className="text-muted-foreground">· {ROLE_LABELS[i.role]}</span></div>
                  {!i.accepted_at && !expired && !isDealerOwner([i.role]) && <TeamRoleEditor email={i.email} currentRole={i.role} options={assignableTeamRoles(roles).filter(role => !isDealerOwner([role]))} busy={busy || invitationBusy !== null} onSave={role => changeInvitationRole(i, role)} />}
                  <div className="flex items-center gap-2">
                    {!i.accepted_at && !isDealerOwner([i.role]) && <Button size="sm" variant="outline" disabled={busy || invitationBusy !== null} onClick={() => {
                      setSetup(current => ({ email: i.email, role: i.role, revision: current.revision + 1 }));
                      requestAnimationFrame(() => document.getElementById("in-person-team-setup")?.scrollIntoView({ block: "center", behavior: "smooth" }));
                    }}>Set up in person</Button>}
                    {i.accepted_at ? <Badge className="bg-success text-success-foreground">Verified</Badge> : expired ? <Badge variant="secondary">Expired</Badge> : direct ? (
                      <Button size="sm" variant="outline" disabled={busy || invitationBusy !== null} onClick={() => void resendCode(i.id)}>Resend email code</Button>
                    ) : (
                      <>
                        <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(link(i.token)).then(() => toast.success("Link copied"))}><Copy /> Copy link</Button>
                        <Button size="sm" variant="outline" disabled={busy || invitationBusy !== null} onClick={async () => { setBusy(true); try { const r = await sendInvite({ data: { invitationId: i.id, resend: true } }).catch(() => ({ ok: false as const, message: "The email couldn't be sent." })); if (r.ok) toast.success(`Invitation emailed to ${i.email}`); else toast.error(r.message); } finally {setBusy(false);} }}>Email invite</Button>
                      </>
                    )}
                    {!i.accepted_at && <Button size="sm" variant="outline" disabled={busy || invitationBusy !== null} aria-label={`Remove invitation for ${i.email}`} onClick={() => void revoke(i.id, i.email)}><Trash2 /> Remove invitation</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
