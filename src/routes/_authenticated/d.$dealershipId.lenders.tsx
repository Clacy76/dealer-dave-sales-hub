import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { lendersQuery, label } from "@/lib/crm/queries";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/lenders")({
  head: () => pageMeta("Lenders — DealerIQ Sales Hub", "Lender partner profiles and integration status."),
  component: Lenders,
});

const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
const TYPES = ["bank", "credit_union", "captive", "finance_company", "buy_here_pay_here", "other"];
const CHANNELS: Record<string, string> = { none: "None yet", routeone: "RouteOne", dealertrack: "Dealertrack", direct: "Direct with lender", other: "Other" };

function Lenders() {
  const { dealershipId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const lenders = useQuery(lendersQuery(dealershipId));
  const manager = isManager(roles);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form); const s = (k: string) => String(f.get(k) ?? "").trim() || null;
    const { error } = await supabase.from("lenders").insert({
      dealership_id: dealershipId, created_by: user.id, name: String(f.get("name")).trim(), lender_type: String(f.get("type")),
      contact_name: s("cname"), contact_email: s("cemail"), contact_phone: s("cphone"), program_notes: s("notes"),
      submission_channel: String(f.get("channel")), integration_status: String(f.get("channel")) === "none" ? "not_configured" : "requested",
    });
    if (error) { toast.error(error.message); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: user.id, action: "lender.created", entity: "lender", details: { name: String(f.get("name")) } });
    toast.success("Lender added."); form.reset();
    qc.invalidateQueries({ queryKey: ["lenders", dealershipId] });
  }
  async function toggle(id: string, active: boolean) {
    const { error } = await supabase.from("lenders").update({ active, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: user.id, action: active ? "lender.activated" : "lender.deactivated", entity: "lender", entity_id: id });
    qc.invalidateQueries({ queryKey: ["lenders", dealershipId] });
  }

  return (
    <>
      <PageHeader title="Lenders" description="Your lender partners, contacts and program notes." />
      <Alert className="mb-6"><AlertDescription>
        Credit applications are switched off. No RouteOne, Dealertrack or lender connection is live, and no SSNs or credit details are collected. Choosing a submission channel only records your plan. It stays "Not connected" until a compliant provider, customer consent and a security review are approved.
      </AlertDescription></Alert>
      {manager ? (
        <form onSubmit={add} className="mb-6 grid gap-3 rounded-lg border bg-card p-4 shadow-card sm:grid-cols-3">
          <div className="space-y-1"><Label htmlFor="name">Lender name</Label><Input id="name" name="name" required maxLength={120} /></div>
          <div className="space-y-1"><Label htmlFor="type">Type</Label><select id="type" name="type" className={sel}>{TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></div>
          <div className="space-y-1"><Label htmlFor="channel">Planned submission channel</Label><select id="channel" name="channel" className={sel}>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="space-y-1"><Label htmlFor="cname">Rep name</Label><Input id="cname" name="cname" maxLength={120} /></div>
          <div className="space-y-1"><Label htmlFor="cemail">Rep email</Label><Input id="cemail" name="cemail" type="email" maxLength={200} /></div>
          <div className="space-y-1"><Label htmlFor="cphone">Rep phone</Label><Input id="cphone" name="cphone" maxLength={40} /></div>
          <div className="space-y-1 sm:col-span-3"><Label htmlFor="notes">Program notes (tiers, max advance, stipulations)</Label><Textarea id="notes" name="notes" maxLength={2000} rows={2} /></div>
          <div><Button type="submit">Add lender</Button></div>
        </form>
      ) : <p className="mb-4 text-sm text-muted-foreground">Only owners and sales managers can add or change lenders.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {(lenders.data ?? []).map((l) => (
          <div key={l.id} className={`rounded-lg border bg-card p-4 ${l.active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-2">
              <div><div className="font-semibold">{l.name}</div><div className="text-xs text-muted-foreground">{label(l.lender_type)}</div></div>
              <Badge variant="outline">{CHANNELS[l.submission_channel]}: Not connected</Badge>
            </div>
            {(l.contact_name || l.contact_email || l.contact_phone) && <p className="mt-2 text-sm">{[l.contact_name, l.contact_email, l.contact_phone].filter(Boolean).join(" · ")}</p>}
            {l.program_notes && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{l.program_notes}</p>}
            {manager && <Button size="sm" variant="ghost" className="mt-2" onClick={() => toggle(l.id, !l.active)}>{l.active ? "Deactivate" : "Reactivate"}</Button>}
          </div>
        ))}
        {!lenders.data?.length && <p className="text-muted-foreground">{lenders.isLoading ? "Loading…" : "No lenders yet."}</p>}
      </div>
    </>
  );
}
