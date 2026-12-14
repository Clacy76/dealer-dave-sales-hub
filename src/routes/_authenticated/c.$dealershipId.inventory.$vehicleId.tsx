import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/WorkspaceShell";
import { Badge } from "@/components/ui/badge";
import { VehicleForm } from "@/components/inventory/VehicleForm";
import { VehiclePhotos } from "@/components/inventory/VehiclePhotos";
import { locationsQuery } from "@/lib/queries";
import { STATUS_LABELS, vehicleQuery, vehicleTitle } from "@/lib/inventory/queries";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/inventory/$vehicleId")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Vehicle details — DealerIQ Salesperson" },
      { name: "description", content: "View-only vehicle details and photos." },
      { property: "og:title", content: "Vehicle details — DealerIQ Salesperson" },
      { property: "og:description", content: "View-only dealership vehicle details." },
    ],
  }),
  component: SalespersonVehicle,
});

/** Salesperson view: details and photos only. No QR, print, edit or status controls; database policies still block writes. */
function SalespersonVehicle() {
  const { dealershipId, vehicleId } = Route.useParams();
  const { data: v, isLoading } = useQuery(vehicleQuery(vehicleId));
  const { data: locations = [] } = useQuery(locationsQuery(dealershipId));
  if (isLoading) return <p role="status">Loading…</p>;
  if (!v || v.dealership_id !== dealershipId) return <p>Vehicle not found.</p>;
  return (
    <>
      <PageHeader
        title={vehicleTitle(v)}
        description={`Stock ${v.stock_number ?? "—"} · VIN ${v.vin ?? "—"}`}
        action={<Link to="/c/$dealershipId/inventory" params={{ dealershipId }} className="text-sm text-primary hover:underline">Back to inventory</Link>}
      />
      <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground"><Badge>{STATUS_LABELS[v.status]}</Badge> View only</p>
      <div className="space-y-10">
        <VehiclePhotos vehicleId={v.id} dealershipId={dealershipId} canEdit={false} />
        <section>
          <h2 className="mb-4 text-lg font-semibold">Details</h2>
          <VehicleForm key={v.updated_at} initial={v} locations={locations} readOnly submitLabel="Save changes" onSubmit={async () => { throw new Error("View only"); }} />
        </section>
      </div>
    </>
  );
}
