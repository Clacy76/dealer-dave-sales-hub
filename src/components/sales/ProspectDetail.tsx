import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Phone, Copy, Sparkles, ExternalLink, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { STAGES, CALL_RESULTS, PURPOSES, callResultLabel, fmtInTz, telHref, templateDraft, type Purpose } from "@/lib/sales/sales";
import { askSalesDaive } from "@/lib/sales/sales.functions";
import { staffName, type SalesCtx } from "./SalesShell";
import { F, selectCls } from "./ProspectList";
import { AppointmentDialog, setApptStatus, type Appt } from "./AppointmentDialog";
import { assignmentPatch } from "@/lib/sales/card-assignment";
import { useSalesListSession } from "@/lib/sales/list-session";
import { COMPANY_TYPES, companyTypeLabel } from "@/lib/sales/directory";

const toLocalInput = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export function ProspectDetail({ ctx, id }: { ctx: SalesCtx; id: string }) {
  const list = useSalesListSession(ctx.userId, ctx.role);
  const back = <Link to="/sales" search={{ view: list.state.view, q: list.state.q, stage: list.state.stage, rep: list.state.rep }} className="mb-4 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">{list.state.view === "find" && list.state.results ? "Back to pulled list" : "Back to leads"}</Link>;
  const location = useLocation();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("diq-sales") });
  const p = useQuery({ queryKey: ["diq-sales-prospect", id], queryFn: async () => { const r = await supabase.from("diq_sales_prospects").select("*").eq("id", id).maybeSingle(); if (r.error) throw r.error; return r.data; } });
  const acts = useQuery({ queryKey: ["diq-sales-acts", id], queryFn: async () => { const r = await supabase.from("diq_sales_activities").select("*").eq("prospect_id", id).order("created_at", { ascending: false }); if (r.error) throw r.error; return r.data; } });
  const appts = useQuery({ queryKey: ["diq-sales-appts", id], queryFn: async () => { const r = await supabase.from("diq_sales_appointments").select("*").eq("prospect_id", id).order("starts_at", { ascending: false }); if (r.error) throw r.error; return r.data as Appt[]; } });
  const [editAppt, setEditAppt] = useState<Appt | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const focusCallLog = new URLSearchParams(location.searchStr).get("log") === "call";
  useEffect(() => {
    if (p.data && focusCallLog) {
      const panel = document.getElementById("log-call");
      panel?.scrollIntoView({ behavior: "smooth", block: "start" });
      panel?.focus();
    }
  }, [p.data, focusCallLog]);

  if (p.isPending) return <p role="status">Loading…</p>;
  if (!p.data) return <div><p className="mb-3">This prospect doesn't exist or isn't assigned to you.</p>{back}</div>;
  const pr = p.data;

  const saveInfo = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const v = (k: string) => (String(f.get(k) ?? "").trim() || null);
    const next = v("next");
    const patch: { assigned_rep?: string | null; [k: string]: string | null | undefined } = { store_name: v("store_name") ?? pr.store_name, group_name: v("group_name"), address_line: v("address_line"), city: v("city"), state: v("state"), contact_name: v("contact_name"), contact_title: v("contact_title"), phone: v("phone"), email: v("email"), website: v("website"), dealership_kind: v("dealership_kind") ?? pr.dealership_kind, company_type: v("company_type") ?? pr.company_type, stage: v("stage") ?? pr.stage, next_follow_up_at: next ? new Date(next).toISOString() : null };
    if (ctx.role === "manager") {
      const change = assignmentPatch(pr.assigned_rep, v("rep"));
      if ('assigned_rep' in change && !window.confirm(change.assigned_rep ? "Change this lead's assigned salesperson?" : "Remove the assigned salesperson from this lead?")) return;
      Object.assign(patch, change);
    }
    setBusy(true); const r = await supabase.from("diq_sales_prospects").update(patch as never).eq("id", id); setBusy(false);
    if (r.error) toast.error(r.error.message); else { toast.success("Saved"); refresh(); }
  };
  const logActivity = async (kind: "note" | "call", call_result: string | null, body: string, follow: string) => {
    setBusy(true);
    const r = await supabase.from("diq_sales_activities").insert({ prospect_id: id, author_id: ctx.userId, kind, call_result, body: body.trim() || null, follow_up_at: follow ? new Date(follow).toISOString() : null });
    setBusy(false);
    if (r.error) { toast.error(r.error.message); return false; }
    toast.success(kind === "call" ? `Call logged: ${callResultLabel(call_result)}` : "Note saved"); refresh(); return true;
  };

  return <>
    {back}
    <PageHeader eyebrow={pr.group_name ?? `${companyTypeLabel(pr.company_type)} prospect`} title={pr.store_name} description={[pr.city, pr.state].filter(Boolean).join(", ") || undefined}
      action={pr.phone ? <Button asChild size="lg"><a href={telHref(pr.phone)}><Phone className="mr-1 h-5 w-5" />Call {pr.phone}</a></Button> : undefined} />
    {(pr.address_line || pr.website || pr.source_provider) && <section className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-card p-4 text-sm">
      {pr.address_line && <p className="flex items-start gap-1.5"><MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{pr.address_line}</p>}
      {pr.website && <a href={pr.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">Business website <ExternalLink className="size-3" /></a>}
      {pr.source_provider === "google_maps" && <p className="text-xs text-muted-foreground">Source: Google Maps · Place ID {pr.source_reference}</p>}
    </section>}
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-6">
        <QuickLog busy={busy} onLog={logActivity} />
        <section className="rounded-lg border bg-card p-4"><h2 className="mb-3 font-semibold">Timeline</h2>
          {(acts.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No notes or calls yet.</p> :
          <ol className="space-y-3">{(acts.data ?? []).map((a) => <li key={a.id} className="border-l-2 border-primary/40 pl-3 text-sm">
            <div className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()} · {staffName(ctx.staff, a.author_id)}</div>
            <div className="font-medium">{a.kind === "call" ? `Call — ${callResultLabel(a.call_result)}` : "Note"}</div>
            {a.body && <p className="whitespace-pre-wrap">{a.body}</p>}
            {a.follow_up_at && <div className="text-xs">Follow up: {new Date(a.follow_up_at).toLocaleString()}</div>}
          </li>)}</ol>}
        </section>
        <section className="rounded-lg border bg-card p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Appointments</h2><Button size="sm" onClick={() => setEditAppt(null)}>Schedule</Button></div>
          {(appts.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> :
          <ul className="divide-y text-sm">{(appts.data ?? []).map((a) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div><b className="capitalize">{a.kind}</b> · {fmtInTz(a.starts_at, a.timezone)} <span className={a.status === "cancelled" ? "text-destructive" : "text-muted-foreground"}>({a.status})</span><div className="text-xs text-muted-foreground">{staffName(ctx.staff, a.rep_id)}{a.notes ? ` · ${a.notes}` : ""}</div></div>
            {a.status === "scheduled" && <div className="flex gap-1"><Button size="sm" variant="outline" onClick={() => setEditAppt(a)}>Edit</Button><Button size="sm" variant="outline" onClick={async () => { if (await setApptStatus(a.id, "completed")) refresh(); }}>Done</Button><Button size="sm" variant="ghost" onClick={async () => { if (window.confirm("Cancel this appointment?") && await setApptStatus(a.id, "cancelled")) refresh(); }}>Cancel</Button></div>}
          </li>)}</ul>}
        </section>
      </div>
      <div className="space-y-6">
        <form onSubmit={saveInfo} className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2" key={pr.updated_at}>
          <h2 className="font-semibold sm:col-span-2">Details</h2>
          <F name="store_name" label="Store name" required defaultValue={pr.store_name} /><F name="group_name" label="Group" defaultValue={pr.group_name ?? ""} />
          <div className="sm:col-span-2"><F name="address_line" label="Business address" defaultValue={pr.address_line ?? ""} /></div>
          <F name="city" label="City" defaultValue={pr.city ?? ""} /><F name="state" label="State" defaultValue={pr.state ?? ""} />
          <F name="contact_name" label="Contact name" defaultValue={pr.contact_name ?? ""} /><F name="contact_title" label="Title" defaultValue={pr.contact_title ?? ""} />
          <F name="phone" label="Business phone" type="tel" defaultValue={pr.phone ?? ""} /><F name="email" label="Email" type="email" defaultValue={pr.email ?? ""} />
          <F name="website" label="Business website" type="url" defaultValue={pr.website ?? ""} />
          <div className="grid gap-1"><Label htmlFor="company_type">Company type</Label><select id="company_type" name="company_type" defaultValue={pr.company_type} className={selectCls}>{COMPANY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.short}</option>)}</select></div>
          <div className="grid gap-1"><Label htmlFor="dealership_kind">Dealership type</Label><select id="dealership_kind" name="dealership_kind" defaultValue={pr.dealership_kind} className={selectCls}><option value="unknown">Not confirmed</option><option value="independent">Independent</option><option value="franchise">Franchise</option></select></div>
          <div className="grid gap-1"><Label htmlFor="stage">Stage</Label><select id="stage" name="stage" defaultValue={pr.stage} className={selectCls}>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
          <F name="next" label="Next follow-up" type="datetime-local" defaultValue={toLocalInput(pr.next_follow_up_at)} />
          <div className="grid gap-1 sm:col-span-2"><Label htmlFor="rep">Assigned rep</Label>{ctx.role === "manager" ?
            <select id="rep" name="rep" defaultValue={pr.assigned_rep ?? ""} className={selectCls}><option value="">Unassigned</option>{pr.assigned_rep && !ctx.staff.some(s => s.user_id === pr.assigned_rep) && <option value={pr.assigned_rep}>Current assigned rep (not in this directory)</option>}{ctx.staff.filter(s => s.active || s.user_id === pr.assigned_rep).map((s) => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select>
            : <p className="text-sm">{staffName(ctx.staff, pr.assigned_rep)} <span className="text-xs text-muted-foreground">(managers reassign)</span></p>}</div>
          <div className="flex justify-end sm:col-span-2"><Button disabled={busy}>Save details</Button></div>
        </form>
        <AskDaive prospectId={id} />
        <Drafts ctx={ctx} prospect={pr} />
      </div>
    </div>
    {editAppt !== undefined && <AppointmentDialog ctx={ctx} prospectId={id} appt={editAppt} open onOpenChange={(o) => { if (!o) setEditAppt(undefined); }} onSaved={refresh} />}
  </>;
}

function QuickLog({ busy, onLog }: { busy: boolean; onLog: (k: "note" | "call", r: string | null, body: string, follow: string) => Promise<boolean> }) {
  const [result, setResult] = useState<string | null>(null); const [body, setBody] = useState(""); const [follow, setFollow] = useState("");
  const submit = async (kind: "note" | "call") => { if (kind === "note" && !body.trim()) { toast.error("Write a note first"); return; } if (await onLog(kind, kind === "call" ? result : null, body, follow)) { setBody(""); setFollow(""); setResult(null); } };
  return <section id="log-call" tabIndex={-1} className="scroll-mt-24 rounded-lg border bg-card p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"><h2 className="mb-2 font-semibold">Log a call or note</h2>
    <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Call result">{CALL_RESULTS.map((c) => <Button key={c.id} type="button" size="sm" variant={result === c.id ? "default" : "outline"} aria-pressed={result === c.id} onClick={() => setResult(result === c.id ? null : c.id)}>{c.label}</Button>)}</div>
    <Textarea placeholder="Note (optional for calls)" value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} aria-label="Note" />
    <div className="mt-2 flex flex-wrap items-end gap-2">
      <div className="grid gap-1"><Label htmlFor="follow">Follow-up date/time</Label><Input id="follow" type="datetime-local" value={follow} onChange={(e) => setFollow(e.target.value)} /></div>
      <Button disabled={busy || !result} onClick={() => submit("call")}>Log call</Button>
      <Button variant="outline" disabled={busy} onClick={() => submit("note")}>Save note</Button>
    </div></section>;
}

function AskDaive({ prospectId }: { prospectId: string }) {
  const ask = useServerFn(askSalesDaive);
  const [q, setQ] = useState(""); const [out, setOut] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null); const [loading, setLoading] = useState(false);
  const run = async (task: "prep" | "objection") => {
    if (task === "objection" && !q.trim()) { toast.error("Type the objection first"); return; }
    setLoading(true); setErr(null);
    try { const r = await ask({ data: { prospectId, task, ...(task === "objection" ? { question: q } : {}) } }); if (r.ok) setOut(r.body); else setErr(r.error); }
    catch (e) { setErr(e instanceof Error ? e.message : "D.A.V.E. request failed"); } finally { setLoading(false); }
  };
  return <section className="rounded-lg border bg-card p-4"><h2 className="mb-1 flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-primary" />Ask D.A.V.E.</h2>
    <p className="mb-2 text-xs text-muted-foreground">Uses only this prospect's saved details. Suggestions only — nothing is saved or sent.</p>
    <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={loading} onClick={() => run("prep")}>Prep my call</Button></div>
    <div className="mt-2 flex gap-2"><Input placeholder='Objection, e.g. "We already have a chat tool"' value={q} onChange={(e) => setQ(e.target.value)} aria-label="Objection" /><Button size="sm" disabled={loading} onClick={() => run("objection")}>Suggest answer</Button></div>
    {loading && <p className="mt-2 text-sm" role="status">Thinking…</p>}
    {err && <p className="mt-2 text-sm text-destructive" role="alert">{err}</p>}
    {out && <div className="mt-3 whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">{out}</div>}
  </section>;
}

type Draft = { id: string; purpose: string; source: string; subject: string; body: string; updated_at: string; author_id: string };
function Drafts({ ctx, prospect }: { ctx: SalesCtx; prospect: { id: string; store_name: string; contact_name: string | null } }) {
  const qc = useQueryClient(); const ask = useServerFn(askSalesDaive);
  const drafts = useQuery({ queryKey: ["diq-sales-drafts", prospect.id], queryFn: async () => { const r = await supabase.from("diq_sales_drafts").select("id,purpose,source,subject,body,updated_at,author_id").eq("prospect_id", prospect.id).order("updated_at", { ascending: false }); if (r.error) throw r.error; return r.data as Draft[]; } });
  const [cur, setCur] = useState<{ id: string | null; purpose: Purpose; source: string; subject: string; body: string }>({ id: null, purpose: "first_outreach", source: "manual", subject: "", body: "" });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const me = ctx.staff.find((s) => s.user_id === ctx.userId)?.email;
  const useTemplate = () => { const t = templateDraft(cur.purpose, prospect, me ?? undefined); setCur({ ...cur, ...t, source: "template" }); };
  const useAi = async () => { setBusy(true); setErr(null); try { const r = await ask({ data: { prospectId: prospect.id, task: "draft", purpose: cur.purpose } }); if (r.ok) setCur({ ...cur, subject: r.subject, body: r.body, source: "ai" }); else setErr(r.error); } catch (e) { setErr(e instanceof Error ? e.message : "D.A.V.E. request failed"); } finally { setBusy(false); } };
  const save = async () => {
    if (!cur.subject.trim() && !cur.body.trim()) { toast.error("Draft is empty"); return; }
    setBusy(true);
    const row = { purpose: cur.purpose, source: cur.source, subject: cur.subject, body: cur.body };
    const r = cur.id ? await supabase.from("diq_sales_drafts").update(row).eq("id", cur.id).select("id").single() : await supabase.from("diq_sales_drafts").insert({ ...row, prospect_id: prospect.id, author_id: ctx.userId }).select("id").single();
    setBusy(false);
    if (r.error) { toast.error(r.error.message); return; }
    setCur({ ...cur, id: r.data.id }); toast.success("Draft saved"); qc.invalidateQueries({ queryKey: ["diq-sales-drafts", prospect.id] });
  };
  const copy = async () => { await navigator.clipboard.writeText(`Subject: ${cur.subject}\n\n${cur.body}`); toast.success("Copied — paste into your own email"); };
  return <section className="rounded-lg border bg-card p-4"><h2 className="mb-1 font-semibold">Email drafts</h2>
    <p className="mb-3 text-xs text-muted-foreground">Drafts only. Nothing is sent from DealerIQ — copy into your email after review.</p>
    <div className="mb-2 flex flex-wrap items-end gap-2">
      <div className="grid gap-1"><Label htmlFor="purpose">Purpose</Label><select id="purpose" className={selectCls} value={cur.purpose} onChange={(e) => setCur({ ...cur, purpose: e.target.value as Purpose })}>{PURPOSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></div>
      <Button size="sm" variant="outline" onClick={useTemplate}>Use template</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={useAi}><Sparkles className="mr-1 h-3.5 w-3.5" />Draft with D.A.V.E.</Button>
      <Button size="sm" variant="ghost" onClick={() => setCur({ id: null, purpose: cur.purpose, source: "manual", subject: "", body: "" })}>New</Button>
    </div>
    {err && <p className="mb-2 text-sm text-destructive" role="alert">{err}</p>}
    <Input placeholder="Subject" value={cur.subject} maxLength={300} onChange={(e) => setCur({ ...cur, subject: e.target.value })} aria-label="Subject" className="mb-2" />
    <Textarea rows={10} placeholder="Body" value={cur.body} maxLength={10000} onChange={(e) => setCur({ ...cur, body: e.target.value })} aria-label="Body" />
    <div className="mt-2 flex gap-2"><Button disabled={busy} onClick={save}>{cur.id ? "Save changes" : "Save draft"}</Button><Button variant="outline" onClick={copy}><Copy className="mr-1 h-4 w-4" />Copy</Button></div>
    {(drafts.data ?? []).length > 0 && <ul className="mt-4 divide-y border-t text-sm">{(drafts.data ?? []).map((d) => <li key={d.id} className="flex items-center justify-between gap-2 py-2">
      <button className="truncate text-left hover:underline" onClick={() => setCur({ id: d.id, purpose: d.purpose as Purpose, source: d.source, subject: d.subject, body: d.body })}>{d.subject || "(no subject)"}<span className="block text-xs text-muted-foreground">{PURPOSES.find((x) => x.id === d.purpose)?.label} · {d.source} · {new Date(d.updated_at).toLocaleString()}</span></button>
      {cur.id === d.id && <span className="text-xs text-primary">Open</span>}</li>)}</ul>}
  </section>;
}
