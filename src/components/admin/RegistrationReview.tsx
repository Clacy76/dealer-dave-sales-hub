import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { listProvisioning, resolveProvisioning } from "@/lib/provisioning/review.functions";

type Dealer = { id: string; name: string };

/** Held website registrations: an admin explicitly maps, creates new, or dismisses. Never auto-merges. */
export function RegistrationReview({ dealers }: { dealers: Dealer[] }) {
  const load = useServerFn(listProvisioning); const resolve = useServerFn(resolveProvisioning); const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin", "provisioning"], queryFn: () => load() });
  const [pick, setPick] = useState<Record<string, string>>({}); const [busy, setBusy] = useState<string | null>(null);
  const name = (id: string) => dealers.find((d) => d.id === id)?.name ?? id.slice(0, 8);
  async function act(id: string, action: "map" | "create" | "dismiss") {
    const dealershipId = pick[id];
    if (action === "map" && !dealershipId) { toast.error("Choose the existing dealership first."); return; }
    if (!window.confirm(action === "map" ? `Link this registration to ${name(dealershipId!)} and issue an owner invitation to the registrant's verified email?` : action === "create" ? "Create a new, separate dealership for this registration?" : "Dismiss this registration? No dealership will be created.")) return;
    setBusy(id); const r = await resolve({ data: { id, action, ...(action === "map" ? { dealershipId } : {}) } }); setBusy(null);
    if (!r.ok) { toast.error(r.error); return; }
    if (r.claimPath) { await navigator.clipboard?.writeText(window.location.origin + r.claimPath).catch(() => undefined); toast.success("Done. Owner claim link copied — no email was sent."); } else toast.success("Done.");
    await qc.invalidateQueries({ queryKey: ["admin", "provisioning"] });
  }
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading registrations…</p>;
  if (q.isError) return <p role="alert" className="text-sm text-destructive">Couldn't load registrations.</p>;
  const rows = q.data ?? [];
  if (!rows.length) return <p className="text-sm text-muted-foreground">No website registrations yet.</p>;
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border bg-card p-4 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <strong>{r.dealership_name || "Unnamed"}</strong>
            <span className="rounded border px-2 py-0.5 text-xs">{r.status.replace("_", " ")}</span>
          </div>
          <p className="text-muted-foreground">Agreement {r.source_agreement_id} · {r.owner_email} · {new Date(r.created_at).toLocaleDateString()}{r.dealership_id ? ` · ${name(r.dealership_id)}` : ""}</p>
          {r.status === "review_required" && (
            <div className="mt-3 space-y-2">
              <p>Possible existing match: {r.candidate_ids.map(name).join(", ")}. Nothing has been created or merged.</p>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Existing dealership" className="h-9 rounded-md border border-input bg-background px-2" value={pick[r.id] ?? ""} onChange={(e) => setPick({ ...pick, [r.id]: e.target.value })}>
                  <option value="">Choose existing dealership…</option>
                  {[...r.candidate_ids.map((id) => ({ id, name: name(id) })), ...dealers.filter((d) => !r.candidate_ids.includes(d.id))].map((d) => <option key={d.id} value={d.id}>{d.name} ({d.id.slice(0, 8)})</option>)}
                </select>
                <Button size="sm" disabled={busy === r.id} onClick={() => act(r.id, "map")}>Link to selected</Button>
                <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => act(r.id, "create")}>Create new</Button>
                <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => act(r.id, "dismiss")}>Dismiss</Button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
