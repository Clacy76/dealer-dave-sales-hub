import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { WorkspaceShell, PageHeader, Denied } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { ADMIN_NAV } from "@/lib/admin/admin-access";
import { getConnectorStatus, verifyConnectorCredential } from "@/lib/renquest/settings.functions";

const Pill = ({ ok, yes, no }: { ok: boolean; yes: string; no: string }) =>
  <span className={`rounded px-2 py-0.5 text-xs font-medium ${ok ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{ok ? yes : no}</span>;

export function RenquestConnection() {
  const fetchStatus = useServerFn(getConnectorStatus); const verify = useServerFn(verifyConnectorCredential);
  const qc = useQueryClient(); const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["renquest-connector"], queryFn: () => fetchStatus() });
  if (q.isPending) return <p className="p-10" role="status">Checking connection…</p>;
  if (q.isError) return <Denied message="Platform administrator access is required to view the Command Center connection." />;
  const s = q.data;
  const runVerify = async () => { setBusy(true); try { const r = await verify(); if (r.ok) toast.success("Credential verified. This alone enables nothing."); else toast.error(r.error); qc.invalidateQueries({ queryKey: ["renquest-connector"] }); } finally { setBusy(false); } };
  return <WorkspaceShell title="DealerIQ Corporate" subtitle="Super administrator" nav={ADMIN_NAV}>
    <PageHeader title="Renquest Command Center" eyebrow="Connection" description="Lets the Renquest Command Center manage administrators here through signed, checked requests. Secret values are never shown." />
    <section className="mb-6 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
      <div><div className="text-xs text-muted-foreground">Setup</div><Pill ok={s.configured} yes="Secrets saved" no="Not configured" /></div>
      <div><div className="text-xs text-muted-foreground">Connection (handshake)</div><Pill ok={!!s.handshakeAt} yes={`Verified ${new Date(s.handshakeAt ?? 0).toLocaleString()}`} no="Not connected" /></div>
      <div><div className="text-xs text-muted-foreground">Admin access</div><Pill ok={!!s.handshakeAt} yes="Ready" no="Off until handshake" /></div>
      <div><div className="text-xs text-muted-foreground">Single sign-on</div><Pill ok={s.ssoImplemented} yes="Ready" no="Not implemented" /></div>
      <div className="sm:col-span-2 text-xs text-muted-foreground">Last confirmed grant: {s.lastGrantAt ? new Date(s.lastGrantAt).toLocaleString() : "none"}</div>
    </section>
    <section className="mb-6 rounded-lg border bg-card p-4">
      <h2 className="mb-2 font-semibold">Secrets</h2>
      <ul className="mb-3 space-y-1 text-sm">{s.secrets.map((x) => <li key={x.name} className="flex justify-between"><code>{x.name}</code><span>{x.set ? "Set" : "Missing"}</span></li>)}</ul>
      {!s.configured && <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Create this app's connection in the Renquest Command Center, using this app's published address.</li>
        <li>Add the missing items in Project Settings → Secrets.</li>
        <li>Return here and verify the credential, then run the handshake from the Command Center.</li></ol>}
      <Button className="mt-3" disabled={!s.configured || busy} onClick={runVerify}>Verify credential</Button>
      <p className="mt-2 text-xs text-muted-foreground">Requires two-step verification. Every change also asks the Command Center live; if it can't be reached, the change is refused.</p>
    </section>
    <section className="rounded-lg border bg-card p-4">
      <h2 className="mb-2 font-semibold">Supported access</h2>
      <ul className="mb-4 list-disc pl-5 text-sm"><li>Admin, all dealerships → platform administrator (never owner)</li><li>Manager, one dealership → sales manager at that dealership</li><li>Viewer and other combinations are refused</li></ul>
      <h2 className="mb-2 font-semibold">Recent activity</h2>
      {s.events.length === 0 ? <p className="text-sm text-muted-foreground">No activity yet.</p> :
        <ul className="divide-y text-sm">{s.events.map((e) => <li key={e.id} className="flex justify-between py-1"><span>{e.kind} — {e.ok ? "ok" : String((e.detail as Record<string, unknown>)?.["error"] ?? "denied")}</span><span className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString()}</span></li>)}</ul>}
    </section>
  </WorkspaceShell>;
}
