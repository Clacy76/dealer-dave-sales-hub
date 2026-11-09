import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { AskAssistantButton } from "@/components/assistant/AssistantDock";
import { HandoffControls } from "@/components/crm/HandoffControls";
import { Hs36GiftButton } from "@/components/hs36/Hs36Gift";
import { customersQuery, LEAD_SOURCES, LEAD_STATUSES, label } from "@/lib/crm/queries";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/leads")({
  head: () => pageMeta("Leads — DealerIQ Sales Hub", "Customer and lead records for your dealership."),
  component: Leads,
});

const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";

function Leads() {
  const { dealershipId } = Route.useParams();
  const { user } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const customers = useQuery(customersQuery(dealershipId));
  const team = useQuery(teamQuery(dealershipId));
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const people = (team.data ?? []).filter((m) => m.active);
  const nameOf = (id: string | null) => { const p = people.find((m) => m.user_id === id)?.profile; return id ? (p?.full_name || p?.email || "Teammate") : "Unassigned"; };

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    setBusy(true);
    const dup = await supabase.rpc("find_customer_duplicate", { _dealership_id: dealershipId, _email: String(f.get("email")).trim(), _phone: String(f.get("phone")).trim() });
    const hit = dup.data?.[0];
    if (hit) { setBusy(false); toast.error(hit.mine ? "This contact is already one of your leads." : hit.visible ? "This contact already exists in the CRM. Search for them instead of adding a duplicate." : "This contact already belongs to another salesperson. Ask a manager to reassign."); return; }
    const { data, error } = await supabase.from("customers").insert({
      dealership_id: dealershipId, created_by: user.id,
      first_name: String(f.get("first")).trim(), last_name: String(f.get("last")).trim() || null,
      phone: String(f.get("phone")).trim() || null, email: String(f.get("email")).trim() || null,
      source: String(f.get("source")), assigned_to: user.id,
    }).select("id").single();
    if (!error && data) await supabase.from("conversations").insert({ dealership_id: dealershipId, customer_id: data.id, created_by: user.id, assigned_to: user.id, channel: String(f.get("source")) === "phone" ? "phone" : "in_person" });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Lead added with a new conversation.");
    form.reset();
    qc.invalidateQueries({ queryKey: ["customers", dealershipId] });
    qc.invalidateQueries({ queryKey: ["conversations", dealershipId] });
  }

  async function update(id: string, patch: { status?: string; assigned_to?: string | null }) {
    const { error } = await supabase.from("customers").update(patch).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Saved. Change recorded in the activity log.");
    qc.invalidateQueries({ queryKey: ["customers", dealershipId] });
  }

  const rows = (customers.data ?? []).filter((c) =>
    (!status || c.status === status) &&
    (!q || `${c.first_name} ${c.last_name ?? ""} ${c.phone ?? ""} ${c.email ?? ""}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <>
      <PageHeader title="Leads" description="Customers your team is working. Every status or assignment change is logged." />
      <form onSubmit={create} className="mb-6 grid gap-3 rounded-lg border bg-card p-4 shadow-card sm:grid-cols-6">
        <div className="space-y-1"><Label htmlFor="first">First name</Label><Input id="first" name="first" required maxLength={80} /></div>
        <div className="space-y-1"><Label htmlFor="last">Last name</Label><Input id="last" name="last" maxLength={80} /></div>
        <div className="space-y-1"><Label htmlFor="phone">Phone</Label><Input id="phone" name="phone" maxLength={40} /></div>
        <div className="space-y-1"><Label htmlFor="lemail">Email</Label><Input id="lemail" name="email" type="email" maxLength={200} /></div>
        <div className="space-y-1"><Label htmlFor="source">Source</Label>
          <select id="source" name="source" className={`${sel} w-full`}>{LEAD_SOURCES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></div>
        <div className="flex items-end"><Button type="submit" disabled={busy} className="w-full">Add lead</Button></div>
      </form>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input placeholder="Search name, phone, email" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" aria-label="Search leads" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={sel} aria-label="Filter by status">
          <option value="">All statuses</option>{LEAD_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Customer</th><th className="p-3">Contact</th><th className="p-3">Source</th><th className="p-3">Status</th><th className="p-3">Assigned</th><th className="p-3">Added</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t">
                <td className="p-3 font-medium"><span className="mr-2">{c.first_name} {c.last_name}</span><span className="mr-1 inline-block"><HandoffControls dealershipId={dealershipId} customerId={c.id} /></span><AskAssistantButton focus={{ type: "lead", id: c.id, label: `${c.first_name} ${c.last_name ?? ""}`.trim() }} />{c.status === "sold" && <Hs36GiftButton dealershipId={dealershipId} customerId={c.id} size="sm" className="ml-2 h-7 px-2 text-xs" />}</td>
                <td className="p-3 text-muted-foreground">{c.phone || c.email || "—"}</td>
                <td className="p-3"><Badge variant="secondary">{label(c.source)}</Badge></td>
                <td className="p-3"><select aria-label={`Status for ${c.first_name}`} value={c.status} onChange={(e) => update(c.id, { status: e.target.value })} className={sel}>{LEAD_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></td>
                <td className="p-3"><select aria-label={`Assign ${c.first_name}`} value={c.assigned_to ?? ""} onChange={(e) => update(c.id, { assigned_to: e.target.value || null })} className={sel}>
                  <option value="">Unassigned</option>{people.map((m) => <option key={m.id} value={m.user_id}>{nameOf(m.user_id)}</option>)}</select></td>
                <td className="p-3 text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">{customers.isLoading ? "Loading…" : "No leads yet. Add one above."}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Open a lead's messages in <Link to="/d/$dealershipId/conversations" params={{ dealershipId }} className="underline">Conversations</Link>. Consultants see only leads assigned to them or that they created.</p>
    </>
  );
}
