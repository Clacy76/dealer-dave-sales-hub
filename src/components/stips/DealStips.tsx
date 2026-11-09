import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ClipboardCheck, Link2, ShieldAlert, Copy, Ban, Download, UserCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { KIND_LABEL, KIND_NOTE, STATUS_LABEL, STATUS_TONE, STIP_KINDS, progress, reminderPlan, stipActions, type StipKind, type StipStatus } from "@/lib/stips/states";
import { downloadStip } from "@/lib/stips/stips.functions";
import { cn } from "@/lib/utils";

const TONE_CLS = { red: "border-destructive/40 bg-destructive/10 text-destructive", amber: "border-kpi-amber/40 bg-kpi-amber/10 text-kpi-amber", blue: "border-kpi-blue/40 bg-kpi-blue/10 text-kpi-blue", green: "border-kpi-green/40 bg-kpi-green/10 text-kpi-green" };
export const StipBadge = ({ s }: { s: StipStatus }) => <span className={cn("rounded-full border px-2 py-0.5 text-xs font-semibold", TONE_CLS[STATUS_TONE[s]])}>{STATUS_LABEL[s]}</span>;
const fmt = (s: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
type Run = (fn: () => PromiseLike<{ error: { message: string } | null }>, ok?: string) => Promise<boolean>;

export function DealStips({ dealershipId, dealId, customerId, manager }: { dealershipId: string; dealId: string; customerId: string; manager: boolean }) {
  const qc = useQueryClient();
  const key = ["deal-stips", dealId];
  const q = useQuery({ queryKey: key, queryFn: async () => {
    const [stips, links, ver, settings, consent] = await Promise.all([
      supabase.from("deal_stips").select("id, kind, status, reject_reason, scan_status, uploaded_at, file_path, file_deleted_at").eq("deal_id", dealId).order("created_at"),
      supabase.from("stip_links").select("id, channel, delivery_status, expires_at, revoked_at, completed_at, last_viewed_at, created_at").eq("deal_id", dealId).order("created_at", { ascending: false }).limit(5),
      supabase.from("stip_verifications").select("*").eq("deal_id", dealId).order("created_at", { ascending: false }),
      supabase.from("stip_settings").select("*").eq("dealership_id", dealershipId).maybeSingle(),
      supabase.from("followup_consents").select("channel, status, created_at").eq("customer_id", customerId).order("created_at", { ascending: false }),
    ]);
    for (const r of [stips, links, ver, settings, consent]) if (r.error) throw r.error;
    const latest = (ch: string) => consent.data!.find((c) => c.channel === ch)?.status === "granted";
    return { stips: stips.data!, links: links.data!, ver: ver.data!, settings: settings.data, consent: { email: latest("email"), sms: latest("sms") } };
  } });
  const [busy, setBusy] = useState(false); const [token, setToken] = useState<string | null>(null);
  const run: Run = async (fn, ok) => { setBusy(true); const { error } = await fn(); setBusy(false); if (error) { toast.error(error.message); return false; } if (ok) toast.success(ok); qc.invalidateQueries({ queryKey: key }); return true; };
  const d = q.data; const stips = d?.stips ?? [];
  const p = progress(stips.map((s) => s.status as StipStatus));
  const enabled = (d?.settings?.enabled_kinds ?? ["income", "residence", "insurance", "id"]) as StipKind[];
  const missingKinds = enabled.filter((k) => !stips.some((s) => s.kind === k));
  const open = d?.links.find((l) => !l.revoked_at && !l.completed_at && new Date(l.expires_at) > new Date());
  const plan = open ? reminderPlan(open.created_at, d?.settings?.reminder_hours ?? [24, 72, 168], open.expires_at, { outstanding: p.outstanding, revoked: false, now: Date.now() }) : [];
  const createLink = async (channel: "link" | "email" | "sms") => {
    setBusy(true); const { data, error } = await supabase.rpc("stip_create_link", { _deal: dealId, _channel: channel }); setBusy(false);
    if (error) { toast.error(error.message); return; }
    const row = data?.[0]; if (!row) return;
    setToken(row.token); qc.invalidateQueries({ queryKey: key });
    toast.success(channel === "link" ? "Secure link created. Copy it and share it with the customer yourself." : `Link created. ${channel.toUpperCase()} is held — no messaging provider is connected, so nothing was sent.`);
  };
  const url = token ? `${window.location.origin}/stips/${token}` : null;
  const summary = q.isLoading ? "Loading…" : !stips.length ? "No stips on this deal" : p.complete ? `All ${p.total} accepted` : `${p.outstanding} outstanding · ${p.waiting} to review · ${p.accepted}/${p.total} accepted`;

  return (
    <div className="my-4">
      <CollapsiblePanel id="deal-stips" title="Stipulations" icon={<ClipboardCheck className="size-5" />} tone={p.outstanding ? "amber" : "green"} summary={summary}>
        <ul className="space-y-2">
          {stips.map((s) => <StipRow key={s.id} s={s} manager={manager} busy={busy} run={run} />)}
          {!stips.length && <li className="text-sm text-muted-foreground">Add the items this deal needs. Only request what your lender or program requires.</li>}
        </ul>
        {missingKinds.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {missingKinds.map((k) => <Button key={k} size="sm" variant="outline" className="min-h-11" disabled={busy} onClick={() => run(() => supabase.rpc("stip_add", { _deal: dealId, _kinds: [k] }))}>+ {KIND_LABEL[k]}</Button>)}
            {missingKinds.length > 1 && <Button size="sm" className="min-h-11" disabled={busy} onClick={() => run(() => supabase.rpc("stip_add", { _deal: dealId, _kinds: missingKinds }), "Checklist added")}>Add all</Button>}
          </div>
        )}

        <section className="mt-5 rounded-xl border p-4" aria-labelledby="stip-link-h">
          <h3 id="stip-link-h" className="flex items-center gap-2 font-semibold"><Link2 className="size-4" />Secure customer upload link</h3>
          <p className="mt-1 text-xs text-muted-foreground">Expires in {d?.settings?.link_ttl_hours ?? 72} hours. Creating a new link turns off the old one. Files are never emailed.</p>
          {open ? (
            <div className="mt-2 text-sm">
              <p>Active link via <b>{open.channel}</b> · {open.delivery_status === "held_no_provider" ? <Badge variant="outline" className="border-kpi-amber text-kpi-amber">Held — not sent (no provider)</Badge> : <Badge variant="secondary">Shared by staff</Badge>} · expires {fmt(open.expires_at)}{open.last_viewed_at ? ` · customer opened ${fmt(open.last_viewed_at)}` : " · not opened yet"}</p>
              {plan.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Dave reminders planned: {plan.map((r) => fmt(r.at)).join(", ")} — <b>none will send</b> until a messaging provider is connected; they stop when everything is uploaded or the link is turned off.</p>}
              <Button size="sm" variant="ghost" className="mt-1 min-h-11 text-destructive" disabled={busy} onClick={() => run(() => supabase.rpc("stip_revoke_link", { _link: open.id }), "Link turned off")}><Ban className="size-4" />Turn off link</Button>
            </div>
          ) : <p className="mt-2 text-sm text-muted-foreground">{p.outstanding ? "No active link." : "Nothing outstanding."}</p>}
          {url && (
            <div className="mt-2 flex gap-2"><Input readOnly value={url} aria-label="Secure upload link" onFocus={(e) => e.currentTarget.select()} /><Button className="min-h-11" variant="outline" onClick={() => { navigator.clipboard.writeText(url); toast.success("Copied"); }}><Copy className="size-4" />Copy</Button></div>
          )}
          {p.outstanding > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button className="min-h-11" disabled={busy} onClick={() => createLink("link")}>Create link to share</Button>
              <Button className="min-h-11" variant="outline" disabled={busy || !d?.consent.email} title={d?.consent.email ? undefined : "Customer hasn't opted in to email"} onClick={() => createLink("email")}>Dave: email link</Button>
              <Button className="min-h-11" variant="outline" disabled={busy || !d?.consent.sms} title={d?.consent.sms ? undefined : "Customer hasn't opted in to text"} onClick={() => createLink("sms")}>Dave: text link</Button>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Email/text need the customer's opt-in for that channel (email: {d?.consent.email ? "yes" : "no"}, text: {d?.consent.sms ? "yes" : "no"}) and a connected provider. Quiet hours and opt-outs follow your Dave Follow-Up rules.</p>
        </section>

        <Verifications dealId={dealId} manager={manager} rows={d?.ver ?? []} busy={busy} run={run} />

        <div className="mt-4 flex gap-2 rounded-lg border border-kpi-amber/40 bg-kpi-amber/10 p-3 text-xs">
          <ShieldAlert className="size-4 shrink-0 text-kpi-amber" />
          <p>Not connected: messaging provider (email/text), malware scanner, third-party employment/residence verification vendor, HarborShield vault upload. Files are encrypted and stored privately; Dave can check what's missing but never decides credit or judges whether a document is genuine. Stip files are never shared to HarborShield.</p>
        </div>
      </CollapsiblePanel>
    </div>
  );
}

function StipRow({ s, manager, busy, run }: { s: { id: string; kind: string; status: string; reject_reason: string | null; scan_status: string; uploaded_at: string | null; file_path: string | null; file_deleted_at: string | null }; manager: boolean; busy: boolean; run: Run }) {
  const dl = useServerFn(downloadStip);
  const [reason, setReason] = useState(""); const [rejecting, setRejecting] = useState(false);
  const open = async () => {
    const go = async (ack: boolean) => { const r = await dl({ data: { stipId: s.id, acknowledgeUnscanned: ack } }); const blob = new Blob([Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0))], { type: r.mime }); window.open(URL.createObjectURL(blob), "_blank", "noopener"); };
    try { await go(false); } catch (e) {
      if ((e as Error).message.includes("UNSCANNED")) { if (confirm("No malware scanner is connected, so this file has not been scanned. Open it anyway on this device?")) await go(true).catch((x) => toast.error((x as Error).message)); }
      else toast.error((e as Error).message);
    }
  };
  const kind = s.kind as StipKind;
  return (
    <li className="rounded-xl border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{KIND_LABEL[kind]}</span><StipBadge s={s.status as StipStatus} />
        {s.uploaded_at && <span className="text-xs text-muted-foreground">uploaded {fmt(s.uploaded_at)}</span>}
        {s.file_path && s.scan_status === "not_scanned" && <Badge variant="outline">Not scanned</Badge>}
        {s.file_deleted_at && <span className="text-xs text-muted-foreground">file deleted (retention)</span>}
      </div>
      {KIND_NOTE[kind] && <p className="mt-1 text-xs text-muted-foreground">{KIND_NOTE[kind]}</p>}
      {s.reject_reason && <p className="mt-1 text-xs text-destructive">Reason given to customer: {s.reject_reason}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {manager && s.file_path && <Button size="sm" variant="outline" className="min-h-11" onClick={open}><Download className="size-4" />Open file</Button>}
        {stipActions(s.status as StipStatus, s.scan_status, manager).map((a) => a.action === "reject"
          ? <Button key={a.action} size="sm" variant="ghost" className="min-h-11 text-destructive" onClick={() => setRejecting(!rejecting)}>{a.label}</Button>
          : <Button key={a.action} size="sm" variant={a.action === "accept" ? "default" : "outline"} className="min-h-11" disabled={busy} onClick={() => run(() => supabase.rpc("stip_transition", { _stip: s.id, _action: a.action }))}>{a.label}</Button>)}
      </div>
      {rejecting && (
        <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => supabase.rpc("stip_transition", { _stip: s.id, _action: "reject", _reason: reason }), "Rejected — customer can upload again")) { setRejecting(false); setReason(""); } }}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Pay stub is older than 30 days" aria-label="Reason for customer" />
          <Button type="submit" className="min-h-11" disabled={busy || reason.trim().length < 3}>Send back</Button>
        </form>
      )}
    </li>
  );
}

function Verifications({ dealId, manager, rows, busy, run }: { dealId: string; manager: boolean; rows: { id: string; target: string; recipient_name: string; recipient_verified: boolean; purpose: string; authorization_ref: string; status: string }[]; busy: boolean; run: Run }) {
  const [f, setF] = useState({ target: "employer", recipient: "", verified: false, purpose: "", auth: "", confirm: false });
  const [show, setShow] = useState(false);
  return (
    <section className="mt-5 rounded-xl border p-4" aria-labelledby="stip-ver-h">
      <h3 id="stip-ver-h" className="flex items-center gap-2 font-semibold"><UserCheck className="size-4" />Employer / landlord verification</h3>
      <p className="mt-1 text-xs text-muted-foreground">Needs the customer's specific written authorization, a verified recipient, a lawful purpose and F&I approval. No verification provider or approved template is connected, so DealerIQ never contacts employers or landlords — approval only records the sign-off. If you use a consumer reporting agency or background vendor, FCRA permissible purpose, authorization and adverse-action rules apply. An email reply is not a legally valid verification on its own.</p>
      <ul className="mt-2 divide-y text-sm">
        {rows.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="mr-auto"><b className="capitalize">{v.target}</b> · {v.recipient_name}{v.recipient_verified ? " (recipient verified)" : " (recipient not verified)"}<span className="block text-xs text-muted-foreground">{v.purpose} · authorization: {v.authorization_ref}</span></span>
            <Badge variant={v.status === "approved" ? "default" : "secondary"}>{v.status === "approved" ? "Approved — not sent (no provider)" : v.status.replace("_", " ")}</Badge>
            {v.status === "pending_approval" && manager && <>
              <Button size="sm" className="min-h-11" disabled={busy || !v.recipient_verified} onClick={() => run(() => supabase.rpc("stip_verification_decide", { _id: v.id, _action: "approve" }))}>Approve</Button>
              <Button size="sm" variant="outline" className="min-h-11" disabled={busy} onClick={() => run(() => supabase.rpc("stip_verification_decide", { _id: v.id, _action: "reject" }))}>Reject</Button></>}
            {v.status === "pending_approval" && <Button size="sm" variant="ghost" className="min-h-11" disabled={busy} onClick={() => run(() => supabase.rpc("stip_verification_decide", { _id: v.id, _action: "cancel" }))}>Cancel</Button>}
          </li>
        ))}
      </ul>
      {!show ? <Button size="sm" variant="outline" className="mt-2 min-h-11" onClick={() => setShow(true)}>Request verification</Button> : (
        <form className="mt-2 grid gap-2 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => supabase.rpc("stip_verification_create", { _deal: dealId, _target: f.target, _recipient: f.recipient, _verified: f.verified, _purpose: f.purpose, _auth_ref: f.auth }), "Sent to F&I for approval")) setShow(false); }}>
          <div><Label htmlFor="v-t">Type</Label><select id="v-t" className="h-11 w-full rounded-md border bg-background px-2 text-sm" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}><option value="employer">Employer</option><option value="landlord">Landlord</option></select></div>
          <div><Label htmlFor="v-r">Recipient (company / name)</Label><Input id="v-r" value={f.recipient} maxLength={120} onChange={(e) => setF({ ...f, recipient: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label htmlFor="v-p">Lawful purpose</Label><Input id="v-p" value={f.purpose} maxLength={300} placeholder="e.g. Lender requires employment confirmation for this contract" onChange={(e) => setF({ ...f, purpose: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label htmlFor="v-a">Where the customer's signed authorization is kept</Label><Input id="v-a" value={f.auth} maxLength={200} placeholder="e.g. Signed authorization form in deal jacket, dated 11/9" onChange={(e) => setF({ ...f, auth: e.target.value })} /></div>
          <label className="flex min-h-11 items-center gap-2 text-sm"><Checkbox checked={f.verified} onCheckedChange={(v) => setF({ ...f, verified: v === true })} />I confirmed the recipient's contact independently</label>
          <label className="flex min-h-11 items-center gap-2 text-sm"><Checkbox checked={f.confirm} onCheckedChange={(v) => setF({ ...f, confirm: v === true })} />The customer specifically authorized this contact</label>
          <Button type="submit" className="min-h-11 sm:col-span-2" disabled={busy || !f.confirm || !f.recipient.trim() || f.purpose.trim().length < 10 || f.auth.trim().length < 3}>Send to F&I for approval</Button>
        </form>
      )}
    </section>
  );
}
export { STIP_KINDS };
