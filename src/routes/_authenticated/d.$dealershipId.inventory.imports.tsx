import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/lib/use-workspace";
import { canEditInventory, conflictsQuery, importsQuery } from "@/lib/inventory/queries";
import { downloadText, errorsToCSV, type RowError } from "@/lib/inventory/csv";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/inventory/imports")({
  head: () => ({
    meta: [
      { title: "Import history — DealerIQ Platform" },
      { name: "description", content: "Inventory import runs, summaries, row errors and conflicts to review." },
      { property: "og:title", content: "Import history — DealerIQ Platform" },
      { property: "og:description", content: "Inventory import history." },
    ],
  }),
  component: ImportsPage,
});

const KIND: Record<string, string> = {
  duplicate_in_file: "Same VIN or stock number appears more than once in the file",
  vin_stock_mismatch: "VIN matches one vehicle but stock number matches a different vehicle",
  stock_number_has_different_vin: "Stock number already belongs to a vehicle with a different VIN",
};

function ImportsPage() {
  const { dealershipId } = Route.useParams();
  const { roles, user } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const { data: runs = [] } = useQuery(importsQuery(dealershipId));
  const { data: conflicts = [] } = useQuery(conflictsQuery(dealershipId));
  if (!canEditInventory(roles)) return <p>Only owners, sales managers and inventory staff can view import history.</p>;

  async function resolve(id: string, status: "resolved" | "dismissed") {
    const { error } = await supabase.from("inventory_conflicts").update({ status, resolved_by: user.id, resolved_at: new Date().toISOString() }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["inventory-conflicts", dealershipId] });
  }

  return (
    <>
      <PageHeader title="Import history" description="Every run is recorded. Failed or empty files never change vehicles." action={<Link to="/d/$dealershipId/inventory" params={{ dealershipId }} className="text-sm text-primary hover:underline">Back to inventory</Link>} />

      <section className="mb-10">
        <h2 className="mb-3 text-lg font-semibold">Conflicts to review ({conflicts.length})</h2>
        {conflicts.length === 0 ? <p className="text-sm text-muted-foreground">No open conflicts.</p> : (
          <ul className="space-y-2">
            {conflicts.map((c) => {
              const d = c.row_data as Record<string, string | number>;
              return (
                <li key={c.id} className="rounded-lg border bg-card p-3 text-sm">
                  <p className="font-medium">Row {c.row_number}: {KIND[c.kind] ?? c.kind}</p>
                  <p className="font-mono text-xs text-muted-foreground">VIN {d["vin"] ?? "—"} · Stock {d["stock_number"] ?? "—"}</p>
                  <p className="text-xs text-muted-foreground">This row was not applied. Fix the vehicle or the file, then mark it resolved.</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {c.vehicle_id && <Button asChild size="sm" variant="outline"><Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: c.vehicle_id }}>Open matched vehicle</Link></Button>}
                    {c.other_vehicle_id && <Button asChild size="sm" variant="outline"><Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: c.other_vehicle_id }}>Open other vehicle</Link></Button>}
                    <Button size="sm" onClick={() => resolve(c.id, "resolved")}>Mark resolved</Button>
                    <Button size="sm" variant="ghost" onClick={() => resolve(c.id, "dismissed")}>Dismiss</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Runs</h2>
        {runs.length === 0 ? <p className="text-sm text-muted-foreground">No imports yet.</p> : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left"><tr>{["When", "File", "Type", "Result", "Created", "Updated", "Unchanged", "Row problems", "Conflicts", "Flagged missing", ""].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="border-t align-top">
                    <td className="px-3 py-2 whitespace-nowrap">{new Date(r.created_at).toLocaleString()}</td>
                    <td className="px-3 py-2">{r.file_name}{r.warning && <p className="text-xs text-destructive">{r.warning}</p>}</td>
                    <td className="px-3 py-2">{r.mode === "snapshot" ? "Complete list" : "Add & update"}</td>
                    <td className="px-3 py-2"><Badge variant={r.status === "committed" ? "default" : "destructive"}>{r.status === "committed" ? "Committed" : "Rejected"}</Badge></td>
                    <td className="px-3 py-2">{r.created_count}</td>
                    <td className="px-3 py-2">{r.updated_count}</td>
                    <td className="px-3 py-2">{r.unchanged_count}</td>
                    <td className="px-3 py-2">{r.error_rows}</td>
                    <td className="px-3 py-2">{r.conflict_count}</td>
                    <td className="px-3 py-2">{r.missing_flagged_count}</td>
                    <td className="px-3 py-2">{r.error_rows > 0 && <Button size="sm" variant="outline" onClick={() => downloadText(`import-${r.id.slice(0, 8)}-errors.csv`, errorsToCSV(r.errors as RowError[]))}>Errors CSV</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
