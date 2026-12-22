import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { networkQueue, networkReview } from "@/lib/network/network.functions";

/** Platform administrators only (the database also requires two-step verification): employer and lender enrollments wait here; nothing is approved automatically. */
export function NetworkApprovalQueue() {
  const load = useServerFn(networkQueue), review = useServerFn(networkReview), qc = useQueryClient();
  const q = useQuery({ queryKey: ["network", "queue"], queryFn: () => load({ data: {} }), retry: false });
  const [busy, setBusy] = useState<string | null>(null);
  if (q.isPending) return <p role="status" className="my-4 text-sm text-muted-foreground">Loading…</p>;
  if (q.error) return <p role="alert" className="my-4 text-sm text-destructive">{q.error instanceof Error ? q.error.message : "The queue could not be loaded."}</p>;
  if (!q.data.ready) return <p className="my-4 text-sm text-muted-foreground">The DealerIQ network is not open yet. Employer and lender enrollments will wait here for approval once it is released; nothing is approved from a link or a website address.</p>;
  const decide = async (id: string, decision: "approve" | "reject" | "revoke") => { setBusy(id); try { await review({ data: { id, decision } }); toast.success("Saved."); void qc.invalidateQueries({ queryKey: ["network", "queue"] }); } catch (e) { toast.error(e instanceof Error ? e.message : "That decision could not be saved."); } finally { setBusy(null); } };
  return <div className="mt-5">
    <h2 className="text-lg font-semibold">Network enrollments</h2>
    <p className="my-3 text-sm text-muted-foreground">Employers (10 or more employees) and lenders that asked to join. Approving issues their share link; revoking stops it at once.</p>
    {q.data.orgs.length === 0 ? <p className="text-sm text-muted-foreground">No enrollments yet.</p> : <ul className="divide-y divide-border">{q.data.orgs.map((o) => <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-4 text-sm">
      <div className="min-w-0"><p className="font-semibold">{o.name} <span className="font-normal text-muted-foreground">· {o.kind === "employer" ? `Employer, ${o.size_band ?? "size not given"} employees` : "Lender"} · {o.status}</span></p>
        <p className="break-words text-muted-foreground">{o.contact_name}, {o.contact_role} · {o.contact_email ?? "no email"}{o.apply_url ? ` · ${o.apply_url}` : ""}</p></div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {o.status !== "approved" && <Button size="sm" disabled={busy === o.id} onClick={() => void decide(o.id, "approve")}>Approve</Button>}
        {o.status === "pending" && <Button size="sm" variant="outline" disabled={busy === o.id} onClick={() => void decide(o.id, "reject")}>Reject</Button>}
        {o.status === "approved" && <Button size="sm" variant="outline" disabled={busy === o.id} onClick={() => void decide(o.id, "revoke")}>Revoke</Button>}
      </div>
    </li>)}</ul>}
  </div>;
}
