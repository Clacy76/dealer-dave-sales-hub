import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { readSalesPages } from "@/lib/sales/read-pages";
import type { Json } from "@/integrations/supabase/types";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CAMPAIGN_STATUS, EVENT_LABELS, MERGE_FIELDS, SAMPLE_RECORDS, holdLabel, parseSegment, renderMerge, reviewBlockers, type Segment } from "@/lib/sales/campaigns";
import { requestLiveCampaignSend } from "@/lib/sales/campaigns.functions";
import { PARTNER_CATEGORIES, PARTNER_REGIONS, PARTNER_STAGES, SIZE_TIERS, categoryLabel } from "@/lib/sales/partners";
import { staffName, type SalesCtx } from "./SalesShell";
import { selectCls } from "./ProspectList";
import { SimulationBanner } from "./CampaignList";

const CONTENT = ["name", "subject", "body", "followup_subject", "followup_body", "sender_name", "sender_email", "reply_to", "postal_address", "schedule_note"] as const;
type Form = Record<(typeof CONTENT)[number], string> & { batch_cap: number; segment: Segment };
const sameList = (a: string[] = [], b: string[] = []) => a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");
const sameSegment = (a: Segment, b: Segment) => sameList(a.categories, b.categories) && sameList(a.regions, b.regions) && sameList(a.stages, b.stages) && sameList(a.size_tiers, b.size_tiers) && (a.owner ?? "mine") === (b.owner ?? "mine");

export function CampaignDetail({ ctx, id }: { ctx: SalesCtx; id: string }) {
  const qc = useQueryClient(); const liveSend = useServerFn(requestLiveCampaignSend);
  const c = useQuery({ queryKey: ["diq-sales-campaign", id], queryFn: async () => { const r = await supabase.from("diq_sales_campaigns").select("*").eq("id", id).maybeSingle(); if (r.error) throw r.error; return r.data; } });
  const version = c.data?.audience_version ?? 0;
  const recipients = useQuery({ queryKey: ["diq-sales-campaign-recipients", id, version], enabled: version > 0, queryFn: () => readSalesPages((from, to) => supabase.from("diq_sales_campaign_recipients").select("*").eq("campaign_id", id).eq("audience_version", version).order("company_name").order("id").range(from, to)) });
  const messages = useQuery({ queryKey: ["diq-sales-campaign-messages", id], queryFn: () => readSalesPages((from, to) => supabase.from("diq_sales_campaign_messages").select("*").eq("campaign_id", id).order("created_at").order("id").range(from, to)) });
  const events = useQuery({ queryKey: ["diq-sales-campaign-events", id], queryFn: async () => { const r = await supabase.from("diq_sales_campaign_events").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(200); if (r.error) throw r.error; return r.data; } });
  const [form, setForm] = useState<Form | null>(null); const [busy, setBusy] = useState(false); const [sample, setSample] = useState(0); const [liveResult, setLiveResult] = useState<string[] | null>(null);
  const loaded = c.data;
  const saved = useMemo<Form | null>(() => loaded ? { ...Object.fromEntries(CONTENT.map((k) => [k, loaded[k]])) as Record<(typeof CONTENT)[number], string>, batch_cap: loaded.batch_cap, segment: parseSegment(loaded.segment) } : null, [loaded]);
  useEffect(() => { if (saved) setForm(saved); }, [saved?.name, loaded?.content_version, loaded?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("diq-sales-campaign") });

  if (c.isPending) return <p role="status">Loading…</p>;
  if (!loaded || !form || !saved) return <div><p className="mb-3">This campaign doesn't exist or isn't yours to open.</p><Link to="/sales/campaigns" className="font-semibold text-primary underline">Back to campaigns</Link></div>;

  const dirty = CONTENT.some((k) => form[k] !== saved[k]) || form.batch_cap !== saved.batch_cap || !sameSegment(form.segment, saved.segment);
  const stopped = loaded.status === "stopped"; const manager = ctx.role === "manager";
  const all = recipients.data ?? []; const ready = all.filter((r) => r.hold_reasons.length === 0); const held = all.filter((r) => r.hold_reasons.length > 0);
  const blockers = reviewBlockers(saved, { version, ready: ready.length });
  const approved = loaded.status === "approved" && loaded.approved_content_version === loaded.content_version && loaded.approved_audience_version === loaded.audience_version;
  const outcomes = new Map<string, string[]>();
  for (const e of events.data ?? []) if (e.message_id && e.kind.startsWith("outcome_")) outcomes.set(e.message_id, [...(outcomes.get(e.message_id) ?? []), e.kind]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const toggle = (k: "categories" | "regions" | "stages" | "size_tiers", v: string) => { const cur = form.segment[k] ?? []; set("segment", { ...form.segment, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }); };

  const act = async (run: () => PromiseLike<{ error: { message: string } | null; data?: unknown }>, done: string | ((data: unknown) => string)) => {
    setBusy(true); const r = await run(); setBusy(false);
    if (r.error) { toast.error(r.error.message); return false; }
    toast.success(typeof done === "string" ? done : done(r.data)); await refresh(); return true;
  };
  const save = async () => {
    if (loaded.status !== "draft" && !window.confirm("Saving changes cancels the current review or approval. A manager will need to approve again. Continue?")) return;
    const batch_cap = Math.min(100, Math.max(1, Math.round(form.batch_cap) || 1));
    await act(() => supabase.from("diq_sales_campaigns").update({ ...Object.fromEntries(CONTENT.map((k) => [k, form[k]])), batch_cap, segment: form.segment as NonNullable<Json> }).eq("id", id),
      loaded.status === "draft" ? "Draft saved" : "Saved. Approval cancelled; send it for review again.");
  };
  const build = () => act(() => supabase.rpc("diq_sales_campaign_build_audience", { _campaign: id }), (d) => { const x = d as { total: number; ready: number; held: number }; return `Audience built: ${x.ready} cleared, ${x.held} held.`; });
  const simulate = (step: number) => act(() => supabase.rpc("diq_sales_campaign_dispatch_sim", { _campaign: id, _step: step }), (d) => { const x = d as { simulated: number; held: number; remaining: number }; return `Simulation: ${x.simulated} recorded, ${x.held} held, ${x.remaining} over the batch limit. No email was sent.`; });
  const outcome = (message: string, kind: string) => act(() => supabase.rpc("diq_sales_campaign_record_outcome", { _message: message, _kind: kind, _note: "" }), "Outcome recorded");
  const tryLive = async () => { setBusy(true); try { const r = await liveSend({ data: { campaignId: id } }); setLiveResult([r.error, ...r.blockers]); await refresh(); } catch { setLiveResult(["Live sending is not available. Nothing was sent."]); } finally { setBusy(false); } };

  const record = SAMPLE_RECORDS[sample] ?? SAMPLE_RECORDS[0]!;
  const preview = { subject: renderMerge(form.subject, record, form), body: renderMerge(form.body, record, form), follow: renderMerge(form.followup_body, record, form) };
  const step1 = (messages.data ?? []).filter((m) => m.step === 1).length; const step2 = (messages.data ?? []).filter((m) => m.step === 2).length;

  return <>
    <Link to="/sales/campaigns" className="mb-4 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">Back to campaigns</Link>
    <PageHeader eyebrow={`Campaign · owner ${staffName(ctx.staff, loaded.owner_id)}`} title={loaded.name} description={`${CAMPAIGN_STATUS[loaded.status] ?? loaded.status} · message version ${loaded.content_version} · audience ${version === 0 ? "not built" : `version ${version}`}`}
      action={!stopped ? <Button variant="outline" disabled={busy} onClick={() => { if (window.confirm("Stop this campaign? It cannot be restarted.")) void act(() => supabase.rpc("diq_sales_campaign_stop", { _campaign: id }), "Campaign stopped"); }}>Stop campaign</Button> : undefined} />
    <SimulationBanner />
    {dirty && <p role="alert" className="mb-4 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm font-semibold">You have unsaved changes. Save the draft before building the audience or sending for review.</p>}

    <section className="mb-6 rounded-lg border bg-card p-4" aria-label="Audience">
      <h2 className="font-semibold">1. Audience</h2>
      <p className="mb-3 text-sm text-muted-foreground">Pick which saved partner companies to include. Leave a group empty to include all of it. Closed companies are always left out.</p>
      <fieldset disabled={stopped} className="grid min-w-0 gap-4 lg:grid-cols-2">
        <Checks legend="Categories" options={PARTNER_CATEGORIES} values={form.segment.categories ?? []} onToggle={(v) => toggle("categories", v)} />
        <div className="grid min-w-0 gap-4">
          <Checks legend="Regions" options={PARTNER_REGIONS} values={form.segment.regions ?? []} onToggle={(v) => toggle("regions", v)} />
          <Checks legend="Pipeline stage" options={PARTNER_STAGES.filter((s) => s.id !== "closed")} values={form.segment.stages ?? []} onToggle={(v) => toggle("stages", v)} />
          <Checks legend="Size" options={SIZE_TIERS} values={form.segment.size_tiers ?? []} onToggle={(v) => toggle("size_tiers", v)} />
          {manager && loaded.owner_id === ctx.userId && <div className="grid gap-1"><Label htmlFor="seg-owner">Whose companies</Label><select id="seg-owner" className={selectCls} value={form.segment.owner ?? "mine"} onChange={(e) => set("segment", { ...form.segment, owner: e.target.value })}><option value="mine">Mine only</option><option value="all">Whole team</option>{ctx.staff.filter((s) => s.user_id !== ctx.userId).map((s) => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select></div>}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-2"><Button disabled={busy || dirty || stopped} onClick={build}>{version === 0 ? "Build audience" : "Rebuild audience"}</Button>
        {version > 0 && <span className="text-sm"><b>{ready.length}</b> cleared to email · <b>{held.length}</b> held · audience version {version}</span>}</div>
      {version > 0 && loaded.status !== "draft" && <p className="mt-2 text-xs text-muted-foreground">Rebuilding the audience cancels the current review or approval.</p>}
      {version > 0 && <div className="mt-3 max-h-80 overflow-auto rounded-md border"><table className="w-full text-sm"><thead className="sticky top-0 bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">Person</th><th className="p-2">Company</th><th className="p-2">Email</th><th className="p-2">Status</th></tr></thead>
        <tbody>{all.map((r) => <tr key={r.id} className="border-t align-top"><td className="p-2">{r.full_name}</td><td className="p-2">{r.company_name}<div className="text-xs text-muted-foreground">{categoryLabel(r.category)}</div></td><td className="p-2 text-xs">{r.email_key ?? "—"}</td>
          <td className="p-2 text-xs">{r.hold_reasons.length === 0 ? <span className="font-semibold text-primary">Cleared</span> : <span className="font-semibold text-destructive">Held: {r.hold_reasons.map(holdLabel).join("; ")}</span>}</td></tr>)}
          {all.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">{recipients.isPending ? "Loading…" : "This audience is empty or needs rebuilding after a contact change. Press Rebuild audience; if it stays empty, add work contacts to the chosen companies."}</td></tr>}</tbody></table></div>}
    </section>

    <section className="mb-6 rounded-lg border bg-card p-4" aria-label="Message">
      <h2 className="mb-3 font-semibold">2. Message and sender</h2>
      <fieldset disabled={stopped} className="grid min-w-0 gap-4 xl:grid-cols-2">
        <div className="grid min-w-0 content-start gap-3">
          <Field id="cf-name" label="Campaign name" value={form.name} onChange={(v) => set("name", v)} max={200} />
          <Field id="cf-subject" label="Subject" value={form.subject} onChange={(v) => set("subject", v)} max={300} />
          <div className="grid gap-1"><Label htmlFor="cf-body">Message</Label><Textarea id="cf-body" rows={12} value={form.body} onChange={(e) => set("body", e.target.value)} maxLength={10000} /></div>
          <Field id="cf-fsubject" label="Follow-up subject (optional)" value={form.followup_subject} onChange={(v) => set("followup_subject", v)} max={300} />
          <div className="grid gap-1"><Label htmlFor="cf-fbody">Follow-up message (optional, step 2)</Label><Textarea id="cf-fbody" rows={6} value={form.followup_body} onChange={(e) => set("followup_body", e.target.value)} maxLength={10000} /></div>
          <p className="text-xs text-muted-foreground">Merge fields: {MERGE_FIELDS.map((m) => `{{${m}}}`).join(" ")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="cf-sender" label="Sender name" value={form.sender_name} onChange={(v) => set("sender_name", v)} max={200} />
            <Field id="cf-from" label="Sender email" type="email" value={form.sender_email} onChange={(v) => set("sender_email", v)} max={320} />
            <Field id="cf-reply" label="Reply-to email" type="email" value={form.reply_to} onChange={(v) => set("reply_to", v)} max={320} />
            <div className="grid gap-1"><Label htmlFor="cf-cap">Most people per simulated batch (1–100)</Label><Input id="cf-cap" type="number" min={1} max={100} value={form.batch_cap} onChange={(e) => set("batch_cap", Number(e.target.value))} /></div>
            <div className="sm:col-span-2"><Field id="cf-address" label="Business postal address" value={form.postal_address} onChange={(v) => set("postal_address", v)} max={500} /></div>
            <div className="sm:col-span-2"><Field id="cf-schedule" label="Planned timing (a note for the reviewer; nothing is scheduled)" value={form.schedule_note} onChange={(v) => set("schedule_note", v)} max={300} /></div>
          </div>
          <p className="text-xs text-muted-foreground">The sender address is not a verified sending domain. It is recorded for review only.</p>
          <div><Button disabled={busy || !dirty} onClick={save}>Save draft</Button></div>
        </div>
        <div className="min-w-0 rounded-md border bg-muted/30 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Preview with a fictional record</h3>
            <select aria-label="Preview record" className={`${selectCls} max-w-full`} value={sample} onChange={(e) => setSample(Number(e.target.value))}>{SAMPLE_RECORDS.map((r, i) => <option key={r.company} value={i}>{r.full_name || "(no name)"} · {r.company}</option>)}</select></div>
          <p className="text-xs text-muted-foreground">From: {form.sender_name || "[Sender name]"} &lt;{form.sender_email || "sender email not set"}&gt; · Reply-to: {form.reply_to || "not set"}</p>
          <p className="mt-2 text-sm font-semibold" data-testid="preview-subject">{preview.subject.text || "(no subject)"}</p>
          <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-sm" data-testid="preview-body">{preview.body.text || "(no message)"}</pre>
          {form.followup_body.trim() && <><p className="mt-4 text-xs font-semibold uppercase text-muted-foreground">Follow-up (step 2)</p><pre className="mt-1 whitespace-pre-wrap break-words font-sans text-sm">{preview.follow.text}</pre></>}
          {[...preview.subject.unknown, ...preview.body.unknown, ...preview.follow.unknown].length > 0 && <p role="alert" className="mt-2 text-xs font-semibold text-destructive">Unknown merge fields will not be filled in.</p>}
        </div>
      </fieldset>
    </section>

    <section className="mb-6 rounded-lg border bg-card p-4" aria-label="Review and approval">
      <h2 className="mb-3 font-semibold">3. Review and manager approval</h2>
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div><dt className="inline font-semibold">From: </dt><dd className="inline">{saved.sender_name || "—"} &lt;{saved.sender_email || "—"}&gt;</dd></div>
        <div><dt className="inline font-semibold">Reply-to: </dt><dd className="inline">{saved.reply_to || "—"}</dd></div>
        <div><dt className="inline font-semibold">Subject: </dt><dd className="inline">{saved.subject || "—"}</dd></div>
        <div><dt className="inline font-semibold">Planned timing: </dt><dd className="inline">{saved.schedule_note || "Not stated"}</dd></div>
        <div><dt className="inline font-semibold">Audience: </dt><dd className="inline">{version === 0 ? "Not built" : `${ready.length} cleared, ${held.length} held (version ${version})`}</dd></div>
        <div><dt className="inline font-semibold">Postal address: </dt><dd className="inline">{saved.postal_address || "—"}</dd></div>
      </dl>
      {loaded.status === "draft" && blockers.length > 0 && <ul className="mt-3 list-disc rounded-md border border-dashed p-3 pl-8 text-sm text-muted-foreground" aria-label="Before review">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
      {approved && <p role="status" className="mt-3 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">Approved by {staffName(ctx.staff, loaded.approved_by)} on {loaded.approved_at ? new Date(loaded.approved_at).toLocaleString() : ""}: message version {loaded.approved_content_version}, audience version {loaded.approved_audience_version}. Any edit to the message or audience cancels this approval.</p>}
      <p className="mt-3 text-xs text-muted-foreground">US business-to-business marketing still needs review under FTC rules. Keep a clear DealerIQ identity, a real business postal address and an easy unsubscribe; non-US recipients need a separate jurisdiction review. This screen is not a compliance certification. No tracking pixels are used.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {loaded.status === "draft" && <Button disabled={busy || dirty || blockers.length > 0} onClick={() => act(() => supabase.rpc("diq_sales_campaign_submit", { _campaign: id }), "Sent for manager review")}>Send for manager review</Button>}
        {loaded.status === "in_review" && (manager ? <Button disabled={busy || dirty} onClick={() => act(() => supabase.rpc("diq_sales_campaign_approve", { _campaign: id }), "Approved for simulation")}>Approve this exact message and audience</Button> : <p role="status" className="text-sm font-semibold">Waiting for a sales manager to review.</p>)}
        {manager && (loaded.status === "in_review" || loaded.status === "approved") && <Button variant="outline" disabled={busy} onClick={() => act(() => supabase.rpc("diq_sales_campaign_return", { _campaign: id, _note: "" }), "Returned to draft")}>Return to draft</Button>}
      </div>
    </section>

    <section className="mb-6 rounded-lg border bg-card p-4" aria-label="Simulated send">
      <h2 className="font-semibold">4. Simulated send and outcomes</h2>
      <p className="mb-3 text-sm text-muted-foreground">Records what an approved send would do. Each person gets at most one message per step, and anyone who replied, bounced, opted out or booked a meeting gets no follow-up. No email leaves DealerIQ.</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !approved || dirty} onClick={() => simulate(1)}>Run simulated send (step 1)</Button>
        {saved.followup_body.trim() !== "" && <Button variant="outline" disabled={busy || !approved || dirty || step1 === 0} onClick={() => simulate(2)}>Run simulated follow-up (step 2)</Button>}
        <Button variant="ghost" disabled={busy} onClick={tryLive}>Send for real (not available)</Button>
      </div>
      {!approved && !stopped && <p className="mt-2 text-xs text-muted-foreground">Needs a manager's approval of this exact message and audience first.</p>}
      {liveResult && <div role="alert" className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm"><p className="font-semibold">{liveResult[0]}</p><ul className="mt-1 list-disc pl-5">{liveResult.slice(1).map((b) => <li key={b}>{b}</li>)}</ul></div>}
      <p className="mt-3 text-sm">Simulated so far: <b>{step1}</b> in step 1 · <b>{step2}</b> in step 2</p>
      {(messages.data ?? []).length > 0 && <div className="mt-2 overflow-x-auto rounded-md border"><table className="w-full text-sm"><thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">Person</th><th className="p-2">Step</th><th className="p-2">Result</th><th className="p-2">Record what happened</th></tr></thead>
        <tbody>{messages.data!.map((m) => { const done = outcomes.get(m.id) ?? []; return <tr key={m.id} className="border-t align-top"><td className="p-2">{m.full_name}<div className="text-xs text-muted-foreground">{m.company_name} · {m.email_key}</div></td><td className="p-2">{m.step}</td>
          <td className="p-2 text-xs">Simulated, not sent{done.map((k) => <div key={k} className="font-semibold text-foreground">{EVENT_LABELS[k] ?? k}</div>)}</td>
          <td className="p-2"><div className="flex flex-wrap gap-1">{(["reply", "meeting", "bounce", "opt_out"] as const).map((k) => <Button key={k} size="sm" variant="outline" disabled={busy || done.includes(`outcome_${k}`)} onClick={() => outcome(m.id, k)} aria-label={`Record ${k.replace("_", "-")} for ${m.full_name} step ${m.step}`}>{k === "opt_out" ? "Opt-out" : k[0]!.toUpperCase() + k.slice(1)}</Button>)}</div></td></tr>; })}</tbody></table></div>}
    </section>

    <section className="rounded-lg border bg-card p-4" aria-label="History">
      <h2 className="mb-2 font-semibold">History (latest 200 events)</h2>
      <ul className="grid gap-1 text-sm">{(events.data ?? []).map((e) => <li key={e.id} className="flex flex-wrap justify-between gap-2 border-b py-1 last:border-0"><span>{EVENT_LABELS[e.kind] ?? e.kind}{e.email_key ? ` · ${e.email_key}` : ""}{e.kind === "dispatch_simulated" ? ` · step ${(e.detail as { step?: number }).step}, ${(e.detail as { simulated?: number }).simulated} recorded, ${(e.detail as { held?: number }).held} held` : ""}</span>
        <span className="text-xs text-muted-foreground">{staffName(ctx.staff, e.actor_id)} · {new Date(e.created_at).toLocaleString()}</span>
        {e.kind === "approved" && <ApprovedHistory detail={e.detail} />}</li>)}</ul>
    </section>
  </>;
}

function Field({ id, label, value, onChange, max, type }: { id: string; label: string; value: string; onChange: (v: string) => void; max: number; type?: string }) {
  return <div className="grid gap-1"><Label htmlFor={id}>{label}</Label><Input id={id} type={type ?? "text"} value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} /></div>;
}
function Checks({ legend, options, values, onToggle }: { legend: string; options: readonly { id: string; label: string }[]; values: string[]; onToggle: (v: string) => void }) {
  return <fieldset className="min-w-0"><legend className="mb-1 text-sm font-semibold">{legend} <span className="font-normal text-muted-foreground">({values.length === 0 ? "all" : values.length})</span></legend>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">{options.map((o) => <label key={o.id} className="flex items-center gap-1.5"><input type="checkbox" checked={values.includes(o.id)} onChange={() => onToggle(o.id)} />{o.label}</label>)}</div></fieldset>;
}

function ApprovedHistory({ detail }: { detail: Json }) {
  const d = detail && typeof detail === "object" && !Array.isArray(detail) ? detail : {};
  const raw = d["approved_copy"];
  const copy = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const text = (key: string) => typeof copy[key] === "string" ? copy[key] as string : "";
  if (!text("subject")) return null;
  const set = Array.isArray(d["recipient_set"]) ? d["recipient_set"] : [];
  return <details className="w-full rounded border bg-muted/30 p-2 text-xs"><summary className="cursor-pointer font-semibold text-primary">View approved version ({set.length} recipient records)</summary>
    <p className="mt-2">From: {text("sender_name")} &lt;{text("sender_email")}&gt; · Reply-to: {text("reply_to")}</p>
    <p>Planned timing: {text("schedule_note") || "Not stated"}</p><p className="mt-2 font-semibold">{text("subject")}</p>
    <pre className="mt-1 whitespace-pre-wrap break-words font-sans">{text("body")}</pre>
    {text("followup_body") && <><p className="mt-2 font-semibold">Follow-up: {text("followup_subject")}</p><pre className="whitespace-pre-wrap break-words font-sans">{text("followup_body")}</pre></>}
  </details>;
}
