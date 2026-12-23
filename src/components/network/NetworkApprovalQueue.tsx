import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { networkQueue, networkReview } from "@/lib/network/network.functions";
import { isPersonalEmail } from "@/lib/network/network";
import { NetworkShare } from "./NetworkShare";

const STATUS = { pending: "Pending", approved: "Approved", rejected: "Not approved", revoked: "Revoked" } as const;

/** Platform administrators only (the database also requires two-step verification): company totals and employer enrollments; nothing is approved automatically. */
export function NetworkApprovalQueue() {
  const load = useServerFn(networkQueue), review = useServerFn(networkReview), qc = useQueryClient();
  const q = useQuery({ queryKey: ["network", "queue"], queryFn: () => load({ data: {} }), retry: false });
  const [busy, setBusy] = useState<string | null>(null);
  if (q.isPending) return <p role="status" className="my-4 text-sm text-muted-foreground">Loading…</p>;
  if (q.error) return <p role="alert" className="my-4 text-sm text-destructive">{q.error instanceof Error ? q.error.message : "The queue could not be loaded."}</p>;
  if (!q.data.ready) return <p className="my-4 text-sm text-muted-foreground">Employer enrollment is not open yet. Enrollments will wait here for approval once it is released; nothing is approved from a link or a website address.</p>;
  const decide = async (id: string, decision: "approve" | "reject" | "revoke") => { setBusy(id); try { await review({ data: { id, decision } }); toast.success("Saved."); void qc.invalidateQueries({ queryKey: ["network", "queue"] }); } catch (e) { toast.error(e instanceof Error ? e.message : "That decision could not be saved."); } finally { setBusy(null); } };
  const t = q.data.totals, num = (v: number) => v.toLocaleString("en-US");
  const cards = [
    { label: "Employer applications pending", value: t.pending, note: "Waiting for a decision here." },
    { label: "Approved companies", value: t.approved, note: "Each company name counted once." },
    { label: "Reported employee reach", value: t.reach, note: "Headcount the approved companies reported, each company once. Not people who joined." },
    { label: "Verified shoppers through employer links", value: t.attributed, note: "Distinct accounts that verified an email and chose to use a link." },
  ];
  return <div className="mt-5">
    <h2 className="text-lg font-semibold">Network enrollments</h2>
    <p className="my-3 text-sm text-muted-foreground">Employers with 10 or more employees that asked to join. Approving issues their share link; revoking stops it at once. No email is sent either way.</p>
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((c) => <div key={c.label} className="rounded-lg border border-border bg-card p-4 text-card-foreground">
      <dt className="text-sm font-medium">{c.label}</dt><dd className="mt-1 font-display text-3xl font-bold tabular-nums">{num(c.value)}</dd><dd className="mt-1 text-xs text-muted-foreground">{c.note}</dd></div>)}</dl>
    {q.data.orgs.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">No enrollments yet.</p> : <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[56rem] text-left text-sm">
      <thead className="text-xs uppercase text-muted-foreground"><tr><th className="py-2 pr-3 font-medium">Company</th><th className="py-2 pr-3 font-medium">Reported employees</th><th className="py-2 pr-3 font-medium">Status</th><th className="py-2 pr-3 font-medium">Applied</th><th className="py-2 pr-3 font-medium">Verified shoppers</th><th className="py-2 pr-3 font-medium">Share link</th><th className="py-2 font-medium"><span className="sr-only">Decision</span></th></tr></thead>
      <tbody className="divide-y divide-border">{q.data.orgs.map((o) => <tr key={o.id} className="align-top">
        <td className="py-3 pr-3"><p className="font-semibold">{o.name}{o.kind === "lender" ? " (lender)" : ""}</p>
          <p className="break-words text-muted-foreground">{[o.contact_name, o.contact_role, o.contact_email ?? "no email"].filter(Boolean).join(" · ")}</p>
          {isPersonalEmail(o.contact_email) && <p className="text-xs font-medium text-destructive">Personal email address — confirm this is a business contact before approving.</p>}
          {(o.same_name ?? 0) > 0 && <p className="text-xs font-medium text-destructive">Another enrollment uses this company name. Reach counts the company once.</p>}</td>
        <td className="py-3 pr-3 tabular-nums">{typeof o.employee_count === "number" ? num(o.employee_count) : "—"}</td>
        <td className="py-3 pr-3">{STATUS[o.status]}</td>
        <td className="py-3 pr-3 whitespace-nowrap">{o.created_at ? new Date(o.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "—"}</td>
        <td className="py-3 pr-3 tabular-nums">{num(o.attributed ?? 0)}</td>
        <td className="py-3 pr-3">{o.status === "approved" && o.code ? <NetworkShare code={o.code} name={o.name} qr={false} /> : <span className="text-muted-foreground">Only after approval</span>}</td>
        <td className="py-3"><div className="flex flex-wrap gap-2">
          {o.status !== "approved" && <Button size="sm" disabled={busy === o.id} onClick={() => void decide(o.id, "approve")}>Approve</Button>}
          {o.status === "pending" && <Button size="sm" variant="outline" disabled={busy === o.id} onClick={() => void decide(o.id, "reject")}>Reject</Button>}
          {o.status === "approved" && <Button size="sm" variant="outline" disabled={busy === o.id} onClick={() => void decide(o.id, "revoke")}>Revoke</Button>}
        </div></td>
      </tr>)}</tbody></table></div>}
  </div>;
}
