import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VehicleForm, OVERRIDABLE } from "@/components/inventory/VehicleForm";
import { VehiclePhotos } from "@/components/inventory/VehiclePhotos";
import { VehicleCarfaxReports } from "@/components/inventory/VehicleCarfaxReports";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useWorkspace } from "@/lib/use-workspace";
import { locationsQuery } from "@/lib/queries";
import { permanentQrPath } from "@/lib/qr/safe-target";
import { VehicleQrDialog } from "@/components/inventory/VehicleQrDialog";
import { useAssistantFocus, AskAssistantButton } from "@/components/assistant/AssistantDock";
import { CustomerDisplayControl } from "@/components/inventory/CustomerDisplayControl";
import { isOwner } from "@/lib/inventory/customer-display";
import { STATUS_LABELS, canEditInventory, vehicleQuery, vehicleTitle } from "@/lib/inventory/queries";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/inventory/$vehicleId")({
  head: () => ({
    meta: [
      { title: "Vehicle details — DealerIQ Platform" },
      { name: "description", content: "Edit vehicle details, photos and manual overrides." },
      { property: "og:title", content: "Vehicle details — DealerIQ Platform" },
      { property: "og:description", content: "Vehicle detail and photo management." },
    ],
  }),
  component: VehicleDetail,
});

const fmt = (d: string | null) => (d ? new Date(d).toLocaleString() : "—");

function VehicleDetail() {
  const { dealershipId, vehicleId } = Route.useParams();
  const { roles, user, dealership } = useWorkspace(dealershipId);
  const edit = canEditInventory(roles);
  useAssistantFocus({ type: "vehicle", id: vehicleId, label: "This vehicle" });
  const qc = useQueryClient();
  const { data: v, isLoading } = useQuery(vehicleQuery(vehicleId));
  const { data: locations = [] } = useQuery(locationsQuery(dealershipId));
  const { data: scans } = useQuery({ queryKey: ["qr-scans", vehicleId], queryFn: async () => { const { count } = await supabase.from("qr_scans").select("id", { count: "exact", head: true }).eq("vehicle_id", vehicleId); return count ?? 0; } });
  if (isLoading) return <p role="status">Loading…</p>;
  if (!v || v.dealership_id !== dealershipId) return <p>Vehicle not found.</p>;

  const refresh = () => { qc.invalidateQueries({ queryKey: ["vehicle", vehicleId] }); qc.invalidateQueries({ queryKey: ["vehicles", dealershipId] }); };
  const patch = async (p: Database["public"]["Tables"]["vehicles"]["Update"], msg: string, action: string) => {
    const { error } = await supabase.from("vehicles").update(p).eq("id", v.id);
    if (error) { toast.error(error.message); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: user.id, action, entity: "vehicle", entity_id: v.id, details: p as never });
    toast.success(msg); refresh();
  };

  return (
    <>
      <PageHeader
        title={vehicleTitle(v)}
        description={`Stock ${v.stock_number ?? "—"} · VIN ${v.vin ?? "—"}`}
        action={<div className="flex items-center gap-3"><VehicleQrDialog vehicle={v} dealerName={dealership?.name} size="default" label="Generate QR Code" displayLink={{ dealershipId, vehicleId: v.id, canChange: isOwner(roles) }} /><Link to="/d/$dealershipId/inventory" params={{ dealershipId }} className="text-sm text-primary hover:underline">Back to inventory</Link></div>}
      />
      <div className="mb-6 grid gap-3 rounded-lg border bg-card p-4 text-sm sm:grid-cols-3">
        <div><span className="text-muted-foreground">Status</span><div><Badge>{STATUS_LABELS[v.status]}</Badge></div></div>
        <div><span className="text-muted-foreground">Permanent ID</span><div className="font-mono text-xs">{v.id}</div></div>
        <div><span className="text-muted-foreground">Permanent QR link</span><div className="font-mono text-xs break-all">{permanentQrPath(v.public_token)}</div><div className="text-xs text-muted-foreground">{scans ?? 0} scans recorded · opens the verified DealerIQ page, otherwise a safe fallback</div></div>
        <div><span className="text-muted-foreground">Source</span><div>{v.source === "csv" ? "CSV import" : "Manual entry"}</div></div>
        <div><span className="text-muted-foreground">Feed last updated</span><div>{fmt(v.source_updated_at)}</div></div>
        <div><span className="text-muted-foreground">Last seen in an import</span><div>{fmt(v.last_seen_at)}</div></div>
      </div>

      <CustomerDisplayControl dealershipId={dealershipId} vehicle={v} canChange={isOwner(roles)} onSaved={refresh} />

      {v.missing_since && (
        <div role="alert" className="mb-6 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="font-semibold">Missing from the last complete import since {fmt(v.missing_since)}.</p>
          <p className="text-muted-foreground">The vehicle remains saved with its history and permanent QR identity. Confirm what happened:</p>
          {edit && (
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="destructive" onClick={() => patch({ status: "sold", missing_since: null, manual_overrides: [...new Set([...v.manual_overrides, "status"])] }, "Marked sold", "vehicle.missing_marked_sold")}>Mark sold</Button>
              <Button size="sm" variant="outline" onClick={() => patch({ status: v.status === "hidden" ? "available" : v.status, missing_since: null }, "Kept in active inventory", "vehicle.missing_kept")}>Keep — still here</Button>
            </div>
          )}
        </div>
      )}

      {v.manual_overrides.length > 0 && (
        <div className="mb-6 rounded-lg border p-4 text-sm">
          <p className="font-semibold">Manual overrides (re-imports will not change these)</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {v.manual_overrides.map((f) => (
              <span key={f} className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1">
                {f.replace("_", " ")}
                {edit && <button className="text-primary hover:underline" onClick={() => patch({ manual_overrides: v.manual_overrides.filter((x) => x !== f) }, "Override cleared — next import may update this field", "vehicle.override_cleared")} aria-label={`Clear override ${f}`}>clear</button>}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-10">
        <VehicleCarfaxReports vehicle={v} canEdit={edit} />
        <VehiclePhotos vehicleId={v.id} dealershipId={dealershipId} canEdit={edit} />
        <section>
          <h2 className="mb-4 text-lg font-semibold">Details</h2>
          <VehicleForm
            key={v.updated_at}
            initial={v}
            locations={locations}
            readOnly={!edit}
            submitLabel="Save changes"
            onSubmit={async (input) => {
              const changed = OVERRIDABLE.filter((k) => String(input[k] ?? "") !== String((v as Record<string, unknown>)[k] ?? ""));
              const overrides = v.source === "manual" ? v.manual_overrides : [...new Set([...v.manual_overrides, ...changed])];
              const { error } = await supabase.from("vehicles").update({ ...input, manual_overrides: overrides }).eq("id", v.id);
              if (error) throw new Error(error.code === "23505" ? "Another vehicle already uses this VIN or stock number." : error.message);
              await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: user.id, action: "vehicle.updated", entity: "vehicle", entity_id: v.id, details: { fields: changed } });
              toast.success(changed.length && v.source !== "manual" ? `Saved. ${changed.length} field(s) now protected from re-import.` : "Saved");
              refresh();
            }}
          />
        </section>
      </div>
    </>
  );
}
