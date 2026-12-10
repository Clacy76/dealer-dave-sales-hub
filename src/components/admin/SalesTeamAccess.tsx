import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell, PageHeader, Denied } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { ADMIN_NAV } from "@/lib/admin/admin-access";
import { salesAccountLink, SALES_LOGIN_URL } from "@/lib/sales/login";

/** Platform admins grant/change/revoke DealerIQ Sales (internal) access. RPCs re-check platform admin + two-step and audit. */
export function SalesTeamAccess() {
  const { user } = useAuth(); const qc = useQueryClient();
  const [email, setEmail] = useState(""); const [notice, setNotice] = useState<{ kind: "no_account" | "unverified_account"; email: string } | null>(null); const [busy, setBusy] = useState(false);
  const isAdmin = useQuery({ queryKey: ["is-platform-admin", user?.id], enabled: !!user, queryFn: async () => { const r = await supabase.rpc("has_role", { _user_id: user!.id, _role: "platform_admin" }); if (r.error) throw r.error; return !!r.data; } });
  const staff = useQuery({ queryKey: ["diq-sales-admin-staff"], enabled: isAdmin.data === true, queryFn: async () => { const r = await supabase.rpc("diq_sales_directory"); if (r.error) throw r.error; return r.data ?? []; } });
  const audit = useQuery({ queryKey: ["diq-sales-admin-audit"], enabled: isAdmin.data === true, queryFn: async () => { const r = await supabase.from("diq_sales_staff_audit").select("*").order("created_at", { ascending: false }).limit(25); if (r.error) throw r.error; return r.data ?? []; } });
  if (isAdmin.isPending) return <p className="p-10" role="status">Verifying administrator access…</p>;
  if (!isAdmin.data) return <Denied message="Platform administrator access is required." />;
  const refresh = () => { for (const k of ["diq-sales-admin-staff", "diq-sales-admin-audit", "diq-sales-pending", "diq-sales-find", "diq-sales-card-reps", "diq-sales-card-roster"]) qc.invalidateQueries({ queryKey: [k] }); };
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
    <FindAndApprove onChanged={refresh} />
    <AddPerson onChanged={refresh} />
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
  const link = salesAccountLink(notice.email);
  return <section role="status" className="mb-6 rounded-lg border border-warning bg-warning/10 p-4 text-sm">
    <h2 className="mb-1 font-semibold">{notice.kind === "unverified_account" ? `${notice.email} has an account but hasn't verified the email yet` : `No account exists for ${notice.email} yet`}</h2>
    <p className="mb-2">No access was granted. {notice.kind === "unverified_account" ? "Ask them to confirm their email or use Resend account confirmation at the link below. An expired confirmation can be replaced there." : "Share this account-creation link yourself. Nothing is emailed from this page."}</p>
    <ol className="mb-3 list-decimal pl-5"><li>They create an account with exactly this email and confirm it from their inbox.</li><li>Come back here and click Grant access again.</li><li>They open Sales CRM; they'll only see their own leads as a rep.</li></ol>
    <div className="flex flex-wrap gap-2"><Input readOnly value={link} aria-label="Sign-up link" className="max-w-md" onFocus={(e) => e.currentTarget.select()} />
      <Button type="button" variant="outline" onClick={() => { void navigator.clipboard.writeText(link).then(() => toast.success("Link copied")); }}>Copy sign-up link</Button>
      <Button type="button" variant="ghost" onClick={onClose}>Dismiss</Button></div>
    <p className="mt-2 text-xs text-muted-foreground">Signing up gives no DealerIQ Sales or dealership access by itself; only a grant on this page does.</p>
  </section>;
}

type Found = { user_id: string; email: string; full_name: string | null; email_confirmed: boolean; registered_at: string; staff_role: string | null; staff_active: boolean | null; request_status: string | null; is_platform_admin: boolean };

/** Pending requests + server-side, admin-only paged search of registered accounts. Approval is always an explicit click per person. */
function FindAndApprove({ onChanged }: { onChanged: () => void }) {
  const [q, setQ] = useState(""); const [term, setTerm] = useState(""); const [page, setPage] = useState(0); const [busy, setBusy] = useState<string | null>(null);
  const pending = useQuery({ queryKey: ["diq-sales-pending"], queryFn: async () => { const r = await supabase.rpc("diq_sales_pending_requests"); if (r.error) throw r.error; return r.data ?? []; } });
  const found = useQuery({ queryKey: ["diq-sales-find", term, page], enabled: term.length >= 2, queryFn: async () => { const r = await supabase.rpc("diq_sales_find_users", { _q: term, _offset: page * 25 }); if (r.error) throw r.error; return (r.data ?? []) as Found[]; } });
  const approve = async (id: string, label: string, role: "rep" | "manager") => {
    if (!window.confirm(`Approve ${label} as a DealerIQ Sales ${role === "manager" ? "manager" : "rep"}? They'll get the internal Sales CRM and only their own leads${role === "manager" ? " plus team-wide management" : ""}.`)) return;
    setBusy(id); const r = await supabase.rpc("diq_sales_approve", { _user_id: id, _role: role }); setBusy(null);
    if (r.error) { toast.error(r.error.message); return; }
    const st = (r.data as { status: string }).status;
    if (st === "granted") toast.success(`${label} now has Sales access.`); else if (st === "already_active") toast.info(`${label} already has that access — nothing changed.`); else { toast.error(`${label} hasn't confirmed their email yet. No access was granted.`); return; }
    onChanged();
  };
  const approveReq = async (id: string, label: string, role: "rep" | "manager") => {
    if (!window.confirm(`Approve ${label} as a DealerIQ Sales ${role === "manager" ? "manager" : "rep"}? Their login gets Sales access and their card's inquiries go to their own leads.`)) return;
    setBusy(id); const r = await supabase.rpc("diq_sales_approve_request", { _id: id, _role: role }); setBusy(null);
    if (r.error) { toast.error(r.error.message); return; }
    const st = (r.data as { status: string }).status;
    if (st === "granted") toast.success(`${label} is now active; card connected.`); else if (st === "already_active") toast.info(`${label} was already active; card connected.`); else { toast.error(st === "unverified_account" ? `${label} hasn't confirmed that email yet. Nothing was granted.` : `No login uses that email yet. Nothing was granted.`); return; }
    onChanged();
  };
  const fixEmail = async (card: string, label: string, current: string) => {
    const em = window.prompt(`Login email ${label} signs in with (their card's public email can differ):`, current)?.trim(); if (!em || em === current) return;
    setBusy(card); const r = await supabase.rpc("diq_sales_add_person", { _email: em, _name: label, _card: card }); setBusy(null);
    if (r.error) toast.error(r.error.message); else { toast.success("Login email saved."); onChanged(); }
  };
  const reject = async (id: string, label: string) => {
    if (!window.confirm(`Reject ${label}'s request? They get no access.`)) return;
    setBusy(id); const r = await supabase.rpc("diq_sales_reject_request", { _id: id }); setBusy(null);
    if (r.error) toast.error(r.error.message); else { toast.success("Request rejected."); onChanged(); }
  };
  const Actions = ({ id, label }: { id: string; label: string }) => <span className="flex flex-wrap gap-1">
    <Button size="sm" disabled={busy === id} onClick={() => approve(id, label, "rep")}>Approve Sales Rep</Button>
    <Button size="sm" variant="outline" disabled={busy === id} onClick={() => approve(id, label, "manager")}>Approve as Manager</Button></span>;
  return <>
    <section className="mb-6 rounded-lg border bg-card p-4"><h2 className="mb-1 font-semibold">Pending &amp; pre-approved</h2>
      <p className="mb-2 text-sm">Sales Team Login: <a className="text-primary underline" href={SALES_LOGIN_URL}>{SALES_LOGIN_URL}</a>. No invitation email is sent by Add person; copy the first-time link below to share it.</p>
      <p className="mb-2 text-xs text-muted-foreground">People you add or give a card are approved as Sales reps right away. If they have no login yet they wait here as Pre-approved and connect automatically when they sign in with that exact email. Self-requests wait for your Approve.</p>
      {pending.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading…</p> : pending.isError ? <p role="alert" className="text-sm text-destructive">{(pending.error as Error).message}</p>
        : pending.data.length === 0 ? <p className="text-sm text-muted-foreground">Nobody is pending.</p>
        : <ul className="divide-y text-sm">{pending.data.map((p) => { const label = p.full_name || p.email; const ready = p.account === "confirmed"; return <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="min-w-0"><b>{label}</b> · {p.email}{p.status === "preapproved" && <span className="ml-1 rounded bg-primary/15 px-1.5 text-xs font-semibold text-primary">Pre-approved</span>}{p.card_name && <span className="ml-1 rounded bg-muted px-1.5 text-xs">Card: {p.card_name}</span>}
            <span className={`block text-xs ${ready ? "text-muted-foreground" : "text-amber-600"}`}>{ready ? "Login found and confirmed" : p.account === "unconfirmed" ? "Signed up but hasn't confirmed this email yet" : "No login with this email yet — approve after they sign up with it"}{p.note ? ` · “${p.note}”` : ""}</span></span>
          <span className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(salesAccountLink(p.email, !ready)).then(() => toast.success("Sales login link copied — no email sent.")); }}>Copy {ready ? "Sales login" : "first-time login"} link</Button>
            <Button size="sm" disabled={!ready || busy === p.id} onClick={() => approveReq(p.id, label, "rep")}>Approve Sales Rep</Button>
            <Button size="sm" variant="outline" disabled={!ready || busy === p.id} onClick={() => approveReq(p.id, label, "manager")}>Approve as Manager</Button>
            {p.card_user && <Button size="sm" variant="ghost" disabled={busy === p.id} onClick={() => fixEmail(p.card_user!, label, p.email)}>Change login email</Button>}
            <Button size="sm" variant="ghost" disabled={busy === p.id} onClick={() => reject(p.id, label)}>Reject</Button></span></li>; })}</ul>}
    </section>
    <section className="mb-6 rounded-lg border bg-card p-4"><h2 className="mb-1 font-semibold">Find registered user</h2>
      <form className="mb-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setPage(0); setTerm(q.trim()); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email, e.g. Scott" aria-label="Search registered accounts by name or email" className="max-w-xs" />
        <Button type="submit" variant="outline" disabled={q.trim().length < 2}>Search</Button>
      </form>
      {term.length >= 2 && (found.isPending ? <p role="status" className="text-sm text-muted-foreground">Searching…</p> : found.isError ? <p role="alert" className="text-sm text-destructive">{(found.error as Error).message}</p>
        : found.data.length === 0 ? <p className="text-sm text-muted-foreground">No registered account matches “{term}”. They need to sign up first.</p>
        : <>{found.data.length > 1 && <p className="mb-2 text-xs text-amber-600">More than one match — check the email before approving.</p>}
          <ul className="divide-y text-sm">{found.data.map((u) => { const label = u.full_name || u.email; return <li key={u.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0"><b>{label}</b> · {u.email}<span className="block text-xs text-muted-foreground">Registered {new Date(u.registered_at).toLocaleDateString()}{u.is_platform_admin ? " · platform admin (already manages Sales)" : ""}{u.request_status === "pending" ? " · requested access" : ""}</span></span>
            {u.staff_active ? <span className="rounded bg-muted px-2 py-1 text-xs font-semibold">Active {u.staff_role === "manager" ? "manager" : "rep"}</span>
              : !u.email_confirmed ? <span className="text-xs text-amber-600">Email not confirmed — can't approve yet</span>
              : <Actions id={u.user_id} label={label} />}</li>; })}</ul>
          <div className="mt-2 flex gap-2"><Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage((x) => x - 1)}>Previous</Button><Button size="sm" variant="ghost" disabled={found.data.length < 25} onClick={() => setPage((x) => x + 1)}>Next</Button></div></>)}
    </section>
  </>;
}

/** Admin adds a person: creates (or merges into) their single Pending access entry. Never grants access by itself. */
function AddPerson({ onChanged }: { onChanged: () => void }) {
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [busy, setBusy] = useState(false);
  return <form className="mb-6 flex flex-wrap gap-2 rounded-lg border bg-card p-4" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); const r = await supabase.rpc("diq_sales_add_person", { _email: email, _name: name }); setBusy(false);
    if (r.error) { toast.error(r.error.message); return; }
    const d = r.data as { status: string };
    toast.success(d.status === "granted" ? "Added as a Sales rep — login connected." : d.status === "already_active" ? "Already an active team member — card connected." : "Pre-approved. They connect automatically when they sign in with this email.");
    setName(""); setEmail(""); onChanged();
  }}>
    <h2 className="w-full font-semibold">Add person</h2>
    <Input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Full name" className="max-w-xs" />
    <Input type="email" required placeholder="Login email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Login email" className="max-w-xs" />
    <Button disabled={busy}>{busy ? "Adding…" : "Add Sales rep"}</Button>
    <p className="w-full text-xs text-muted-foreground">Adding someone approves them as a Sales rep. No email is sent.</p>
  </form>;
}
