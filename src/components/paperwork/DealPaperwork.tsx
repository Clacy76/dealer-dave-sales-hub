import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSignature, ShieldAlert, FlaskConical } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CONTRACT_LABEL, CREDIT_LABEL, VAULT_LABEL, nextActions, type Doc } from "@/lib/paperwork/states";

const NOTICES = [
  ["Credit application", "Not connected. Needs an approved hosted provider (RouteOne, Dealertrack or partner). DealerIQ never collects SSN, date of birth or income."],
  ["E-signature", "Not connected. Needs an approved e-sign provider with identity checks, ESIGN/UETA consent, signer certificate and tamper-evident PDFs (Scrive is available to connect)."],
  ["HarborShield vault", "Not connected. HarborShield has no partner upload for documents yet and DealerIQ is not a registered partner."],
] as const;

export function DealPaperwork({ dealershipId, dealId, manager }: { dealershipId: string; dealId: string; manager: boolean }) {
  const qc = useQueryClient();
  const key = ["deal-paperwork", dealId];
  const docs = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await supabase.from("deal_documents").select("id,kind,title,status,sandbox,vault_status,signing_mode,updated_at").eq("deal_id", dealId).order("created_at");
    if (error) throw error; return data as Doc[];
  } });
  const [title, setTitle] = useState(""); const [sandbox, setSandbox] = useState(true); const [busy, setBusy] = useState(false);
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true); const { error } = await fn(); setBusy(false);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: key });
  };
  const add = (kind: Doc["kind"]) => run(() => supabase.rpc("deal_paperwork_create", { _deal: dealId, _kind: kind, _title: title.trim() || (kind === "contract" ? "Retail purchase agreement" : "Credit application"), _sandbox: sandbox }).then((r) => { setTitle(""); return r; }));
  const list = docs.data ?? [];
  const credit = list.filter((d) => d.kind === "credit_application"), contracts = list.filter((d) => d.kind === "contract");
  const summary = list.length ? `${credit.length} credit · ${contracts.length} contract · ${contracts.filter((c) => c.status === "signed").length} signed` : "No paperwork yet";

  const Row = ({ d }: { d: Doc }) => {
    const label = (d.kind === "contract" ? CONTRACT_LABEL : CREDIT_LABEL)[d.status];
    const actions = nextActions(d).filter((a) => manager || !a.managerOnly);
    return (
      <li data-crm-surface="entry" className="rounded-xl border bg-muted/30 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{d.title}</span>
          {d.sandbox && <Badge variant="outline" className="gap-1 border-kpi-amber text-kpi-amber"><FlaskConical className="size-3" />TEST</Badge>}
          <Badge>{label}</Badge>
          {d.kind === "contract" && d.status === "signed" && <Badge variant="secondary">Vault: {VAULT_LABEL[d.vault_status]}</Badge>}
          {d.signing_mode && <span className="text-xs text-muted-foreground">{d.signing_mode === "in_store" ? "In-store tablet" : "Secure email link"}</span>}
        </div>
        {!d.sandbox && d.status !== "draft" && <p className="mt-1 text-xs text-muted-foreground">Next step waits for a connected provider — nothing has been sent.</p>}
        {actions.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{actions.map((a) => (
          <Button key={a.action + (a.mode ?? "")} size="sm" variant={a.action === "approve" ? "default" : "outline"} disabled={busy}
            onClick={() => run(() => supabase.rpc("deal_paperwork_transition", { _doc: d.id, _action: a.action, ...(a.mode ? { _mode: a.mode } : {}) }))}>{a.label}</Button>
        ))}</div>}
      </li>
    );
  };

  return (
    <div className="my-4">
      <CollapsiblePanel id="deal-paperwork" title="Deal Paperwork" icon={<FileSignature className="size-5" />} tone="violet" summary={summary}>
        <div className="space-y-4">
          <ul className="grid gap-2 md:grid-cols-3">{NOTICES.map(([t, b]) => (
            <li data-crm-surface="entry" key={t} className="flex gap-2 rounded-xl border border-dashed p-3 text-xs"><ShieldAlert className="size-4 shrink-0 text-kpi-amber" /><span><b className="block text-sm">{t}</b>{b}</span></li>
          ))}</ul>
          <p className="text-xs text-muted-foreground">D.A.I.V.E. can explain these steps to a customer but never fills in answers, submits credit, gives consent or signs.</p>
          <section><h3 className="mb-2 text-sm font-bold">Credit application</h3>
            {credit.length ? <ul className="space-y-2">{credit.map((d) => <Row key={d.id} d={d} />)}</ul> : <p className="text-sm text-muted-foreground">Not sent.</p>}</section>
          <section><h3 className="mb-2 text-sm font-bold">Contracts</h3>
            {contracts.length ? <ul className="space-y-2">{contracts.map((d) => <Row key={d.id} d={d} />)}</ul> : <p className="text-sm text-muted-foreground">No contracts.</p>}</section>
          <div className="flex flex-wrap items-end gap-2 border-t pt-3">
            <div className="min-w-48 flex-1"><Label htmlFor="pw-title" className="text-xs">Name (no customer personal details)</Label><Input id="pw-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Retail purchase agreement" /></div>
            <div className="flex items-center gap-2 pb-2"><Switch id="pw-sb" checked={sandbox} onCheckedChange={setSandbox} /><Label htmlFor="pw-sb" className="text-xs">TEST rehearsal</Label></div>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => add("credit_application")}>Add credit application</Button>
            {manager && <Button size="sm" disabled={busy} onClick={() => add("contract")}>Add contract draft</Button>}
          </div>
        </div>
      </CollapsiblePanel>
    </div>
  );
}
