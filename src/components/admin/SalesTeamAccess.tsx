import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell, PageHeader, Denied } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { ADMIN_NAV } from "@/lib/admin/admin-access";

/** Platform admins grant/change/revoke DealerIQ Sales (internal) access. RPCs re-check platform admin + two-step and audit. */
export function SalesTeamAccess() {
  const { user } = useAuth(); const qc = useQueryClient();
  const [email, setEmail] = useState(""); const [notice, setNotice] = useState<{ kind: "no_account" | "unverified_account"; email: string } | null>(null); const [role, setRole] = useState<"rep" | "manager">("rep"); const [busy, setBusy] = useState(false);
  const isAdmin = useQuery({ queryKey: ["is-platform-admin", user?.id], enabled: !!user, queryFn: async () => { const r = await supabase.rpc("has_role", { _user_id: user!.id, _role: "platform_admin" }); if (r.error) throw r.error; return !!r.data; } });
  const staff = useQuery({ queryKey: ["diq-sales-admin-staff"], enabled: isAdmin.data === true, queryFn: async () => { const r = await supabase.rpc("diq_sales_directory"); if (r.error) throw r.error; return r.data ?? []; } });
  const audit = useQuery({ queryKey: ["diq-sales-admin-audit"], enabled: isAdmin.data === true, queryFn: async () => { const r = await supabase.from("diq_sales_staff_audit").select("*").order("created_at", { ascending: false }).limit(25); if (r.error) throw r.error; return r.data ?? []; } });
  if (isAdmin.isPending) return <p className="p-10" role="status">Verifying administrator access…</p>;
  if (!isAdmin.data) return <Denied message="Platform administrator access is required." />;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["diq-sales-admin-staff"] }); qc.invalidateQueries({ queryKey: ["diq-sales-admin-audit"] }); };
  const grant = async (em: string, rl: string) => {
    setBusy(true); const r = await supabase.rpc("diq_sales_grant", { _email: em, _role: rl }); setBusy(false);
    if (r.error) { toast.error(r.error.message); return; }
    const s = (r.data as { status: string }).status;
    if (s === "granted") { toast.success("Access saved"); setEmail(""); setNotice(null); refresh(); }
    else setNotice({ kind: s === "unverified_account" ? "unverified_account" : "no_account", email: em.trim().toLowerCase() });
  };
  const revoke = async (id: string, em: string) => {
    if (window.prompt(`Revoke DealerIQ Sales access from ${em}?\n\nType REVOKE to confirm.`) !== "REVOKE") return;
    setBusy(true); const r = await supabase.rpc("diq_sales_revoke", { _user_id: id, _confirm: "REVOKE" }); setBusy(false);
    if (r.error) toast.error(r.error.message); else { toast.success("Access revoked"); refresh(); }
  };
  return <WorkspaceShell title="DealerIQ Corporate" subtitle="Super administrator" nav={ADMIN_NAV}>
    <PageHeader eyebrow="Internal" title="DealerIQ Sales team" description="Who can use the internal DealerIQ Sales CRM. Reps see their own prospects; managers see and assign all. Dealership staff are never listed here." />
    <form className="mb-6 flex flex-wrap gap-2 rounded-lg border bg-card p-4" onSubmit={(e) => { e.preventDefault(); grant(email, role); }}>
      <Input type="email" required placeholder="name@dealeriq.co" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Verified account email" className="max-w-xs" />
      <select value={role} onChange={(e) => setRole(e.target.value as "rep" | "manager")} aria-label="Role" className="h-9 rounded-md border border-input bg-background px-2 text-sm"><option value="rep">Sales rep</option><option value="manager">Sales manager</option></select>
      <Button disabled={busy}>Grant access</Button>
      <p className="w-full text-xs text-muted-foreground">Works only for an existing account with a verified email. Requires two-step verification. Every change is recorded below.</p>
    </form>
    {notice && <NoticePanel notice={notice} onClose={() => setNotice(null)} />}
    <section className="mb-6 rounded-lg border bg-card p-4"><h2 className="mb-3 font-semibold">Team</h2>
      {staff.isError ? <p className="text-sm text-destructive">{(staff.error as Error).message}</p> : (staff.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No one has DealerIQ Sales access yet.</p> :
      <ul className="divide-y text-sm">{staff.data!.map((s) => <li key={s.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span>{s.email} · <b>{s.role === "manager" ? "Manager" : "Rep"}</b> {!s.active && <span className="text-muted-foreground">(revoked)</span>}</span>
        <span className="flex gap-1">{s.active ? <><Button size="sm" variant="outline" disabled={busy} onClick={() => grant(s.email, s.role === "manager" ? "rep" : "manager")}>Make {s.role === "manager" ? "rep" : "manager"}</Button><Button size="sm" variant="destructive" disabled={busy} onClick={() => revoke(s.user_id, s.email)}>Revoke</Button></>
          : <Button size="sm" variant="outline" disabled={busy} onClick={() => grant(s.email, s.role)}>Restore</Button>}</span></li>)}</ul>}
    </section>
    <section className="rounded-lg border bg-card p-4"><h2 className="mb-3 font-semibold">Access history</h2>
      <ul className="divide-y text-sm">{(audit.data ?? []).map((a) => <li key={a.id} className="py-1.5">{new Date(a.created_at).toLocaleString()} · <b>{a.action}</b> · {a.target_email}{a.role ? ` (${a.role})` : ""}</li>)}</ul>
    </section>
  </WorkspaceShell>;
}

function NoticePanel({ notice, onClose }: { notice: { kind: "no_account" | "unverified_account"; email: string }; onClose: () => void }) {
  const link = `${window.location.origin}/auth?mode=signup&email=${encodeURIComponent(notice.email)}&next=${encodeURIComponent("/sales")}`;
  return <section role="status" className="mb-6 rounded-lg border border-warning bg-warning/10 p-4 text-sm">
    <h2 className="mb-1 font-semibold">{notice.kind === "unverified_account" ? `${notice.email} has an account but hasn't verified the email yet` : `No account exists for ${notice.email} yet`}</h2>
    <p className="mb-2">No access was granted. {notice.kind === "unverified_account" ? "Ask them to open the confirmation email DealerIQ already sent (check spam), or sign in at the link below to get a new one." : "Send them this sign-up link yourself. Nothing is emailed from this page."}</p>
    <ol className="mb-3 list-decimal pl-5"><li>They create an account with exactly this email and confirm it from their inbox.</li><li>Come back here and click Grant access again.</li><li>They open Sales CRM; they'll only see their own leads as a rep.</li></ol>
    <div className="flex flex-wrap gap-2"><Input readOnly value={link} aria-label="Sign-up link" className="max-w-md" onFocus={(e) => e.currentTarget.select()} />
      <Button type="button" variant="outline" onClick={() => { void navigator.clipboard.writeText(link).then(() => toast.success("Link copied")); }}>Copy sign-up link</Button>
      <Button type="button" variant="ghost" onClick={onClose}>Dismiss</Button></div>
    <p className="mt-2 text-xs text-muted-foreground">Signing up gives no DealerIQ Sales or dealership access by itself; only a grant on this page does.</p>
  </section>;
}
