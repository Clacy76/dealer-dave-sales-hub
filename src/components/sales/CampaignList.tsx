import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { readSalesPages } from "@/lib/sales/read-pages";
import type { Json } from "@/integrations/supabase/types";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CAMPAIGN_STATUS, CAMPAIGN_TEMPLATES, holdLabel, providerStatus } from "@/lib/sales/campaigns";
import { staffName, type SalesCtx } from "./SalesShell";
import { selectCls } from "./ProspectList";

/** Shown on every campaign screen: this build can only simulate. */
export function SimulationBanner() {
  const status = providerStatus();
  return <aside role="status" aria-label="Sending status" className="mb-6 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-sm">
    <p className="flex items-center gap-2 font-semibold"><ShieldAlert className="size-4" />Simulation only. No email can be sent from here.</p>
    <p className="mt-1 text-muted-foreground">{status.providerLabel}. "Simulated send" records what would happen and nothing leaves DealerIQ. Before real sending:</p>
    <ul className="mt-1 list-disc pl-5 text-muted-foreground">{status.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
  </aside>;
}

export function CampaignList({ ctx }: { ctx: SalesCtx }) {
  const qc = useQueryClient(); const navigate = useNavigate(); const [creating, setCreating] = useState(false);
  const campaigns = useQuery({ queryKey: ["diq-sales-campaigns"], queryFn: () => readSalesPages((from, to) => supabase.from("diq_sales_campaigns").select("id,name,status,owner_id,audience_version,updated_at").order("updated_at", { ascending: false }).order("id").range(from, to)) });
  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget); const name = String(fd.get("name") ?? "").trim(); const t = CAMPAIGN_TEMPLATES.find((x) => x.id === fd.get("template"));
    const r = await supabase.from("diq_sales_campaigns").insert({ name, owner_id: ctx.userId, created_by: ctx.userId,
      ...(t ? { segment: t.segment as NonNullable<Json>, subject: t.subject, body: t.body, followup_subject: t.followup_subject, followup_body: t.followup_body } : {}) }).select("id").single();
    if (r.error) { toast.error(r.error.message); return; }
    await qc.invalidateQueries({ queryKey: ["diq-sales-campaigns"] }); setCreating(false);
    await navigate({ to: "/sales/campaigns/$campaignId", params: { campaignId: r.data.id } });
  };
  return <>
    <PageHeader eyebrow="Internal · partner outreach" title="Campaigns" description={ctx.role === "manager" ? "The team's campaign drafts. You review and approve before any simulated send." : "Your campaign drafts. A sales manager approves before any simulated send."}
      action={<Button onClick={() => setCreating(true)}><Plus className="mr-1 size-4" />New campaign</Button>} />
    <SimulationBanner />
    {campaigns.isError ? <p role="alert" className="text-destructive">Could not load campaigns: {(campaigns.error as Error).message}</p> :
    <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full text-sm">
      <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">Campaign</th><th className="p-2">Status</th><th className="p-2">Owner</th><th className="p-2">Audience</th><th className="p-2">Updated</th></tr></thead>
      <tbody>{(campaigns.data ?? []).map((c) => <tr key={c.id} className="border-t">
        <td className="p-2"><Link to="/sales/campaigns/$campaignId" params={{ campaignId: c.id }} className="font-medium text-primary hover:underline">{c.name}</Link></td>
        <td className="p-2">{CAMPAIGN_STATUS[c.status] ?? c.status}</td><td className="p-2 text-xs">{staffName(ctx.staff, c.owner_id)}</td>
        <td className="p-2 text-xs">{c.audience_version === 0 ? "Not built" : `Version ${c.audience_version}`}</td><td className="p-2 text-xs">{new Date(c.updated_at).toLocaleString()}</td></tr>)}
        {(campaigns.data ?? []).length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">{campaigns.isPending ? "Loading…" : "No campaigns yet. Start one from a template."}</td></tr>}</tbody>
    </table></div>}
    <Suppressions ctx={ctx} />
    <Dialog open={creating} onOpenChange={setCreating}><DialogContent><DialogHeader><DialogTitle>New campaign</DialogTitle><DialogDescription>Creates an editable draft. Nothing is sent.</DialogDescription></DialogHeader>
      <form onSubmit={create} className="grid gap-3">
        <div className="grid gap-1"><Label htmlFor="nc-name">Campaign name</Label><Input id="nc-name" name="name" required maxLength={200} placeholder="CRM / DMS introductions" /></div>
        <div className="grid gap-1"><Label htmlFor="nc-template">Start from</Label><select id="nc-template" name="template" className={selectCls} defaultValue={CAMPAIGN_TEMPLATES[0].id}>{CAMPAIGN_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}<option value="">Blank draft</option></select></div>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setCreating(false)}>Cancel</Button><Button>Create draft</Button></div>
      </form></DialogContent></Dialog>
  </>;
}

function Suppressions({ ctx }: { ctx: SalesCtx }) {
  const qc = useQueryClient(); const [email, setEmail] = useState("");
  const list = useQuery({ queryKey: ["diq-sales-suppressions"], queryFn: async () => { const r = await supabase.from("diq_sales_suppressions").select("*").order("created_at", { ascending: false }).limit(500); if (r.error) throw r.error; return r.data; } });
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await supabase.rpc("diq_sales_suppress", { _email: email, _reason: "manual", _note: "" });
    if (r.error) { toast.error(r.error.code === "23514" ? "Enter a full email address." : r.error.message); return; }
    toast.success(r.data ? "Added to the shared do-not-email list" : "That address is already on the shared list"); setEmail(""); void qc.invalidateQueries({ queryKey: ["diq-sales-suppressions"] });
  };
  const remove = async (id: string) => {
    if (!window.confirm("Remove this address from the shared do-not-email list?")) return;
    const r = await supabase.from("diq_sales_suppressions").delete().eq("id", id);
    if (r.error) toast.error(r.error.message); else void qc.invalidateQueries({ queryKey: ["diq-sales-suppressions"] });
  };
  return <section className="mt-8 rounded-lg border bg-card p-4" aria-label="Shared do-not-email list">
    <h2 className="font-semibold">Shared do-not-email list</h2>
    <p className="mb-3 text-sm text-muted-foreground">One list for every Sales campaign and every rep. Opt-outs and bounces recorded on any campaign land here automatically and are checked again at approval and at each simulated send. {ctx.role === "manager" ? "Only managers can remove an address." : "You see the addresses you added; the whole list still applies to your campaigns."}</p>
    <form onSubmit={add} className="mb-3 flex flex-wrap items-end gap-2"><div className="grid gap-1"><Label htmlFor="sup-email">Email address</Label><Input id="sup-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-72 max-w-full" /></div><Button variant="outline">Add to do-not-email</Button></form>
    {(list.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">{list.isPending ? "Loading…" : "No addresses listed."}</p> :
      <ul className="grid gap-1 text-sm">{list.data!.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded border px-2 py-1"><span>{s.email_key} <span className="text-xs text-muted-foreground">· {holdLabel(`suppressed_${s.reason}`)} · {new Date(s.created_at).toLocaleDateString()}</span></span>
        {ctx.role === "manager" && <Button size="sm" variant="ghost" onClick={() => remove(s.id)} aria-label={`Remove ${s.email_key}`}>Remove</Button>}</li>)}</ul>}
  </section>;
}
