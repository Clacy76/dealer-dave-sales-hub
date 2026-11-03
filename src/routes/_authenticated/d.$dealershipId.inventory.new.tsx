import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/WorkspaceShell";
import { VehicleForm } from "@/components/inventory/VehicleForm";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/lib/use-workspace";
import { locationsQuery } from "@/lib/queries";
import { canEditInventory } from "@/lib/inventory/queries";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/inventory/new")({
  head: () => ({
    meta: [
      { title: "Add vehicle — DealerIQ Platform" },
      { name: "description", content: "Manually add a vehicle to inventory." },
      { property: "og:title", content: "Add vehicle — DealerIQ Platform" },
      { property: "og:description", content: "Manual vehicle entry." },
    ],
  }),
  component: NewVehicle,
});

function NewVehicle() {
  const { dealershipId } = Route.useParams();
  const { roles, user } = useWorkspace(dealershipId);
  const { data: locations = [] } = useQuery(locationsQuery(dealershipId));
  const nav = useNavigate();
  const qc = useQueryClient();
  if (!canEditInventory(roles)) return <p>Only owners, sales managers and inventory staff can add vehicles.</p>;
  return (
    <>
      <PageHeader title="Add vehicle" description="A VIN or stock number is required. Everything else can be filled in later." action={<Link to="/d/$dealershipId/inventory" params={{ dealershipId }} className="text-sm text-primary hover:underline">Back to inventory</Link>} />
      <VehicleForm
        locations={locations}
        submitLabel="Add vehicle"
        onSubmit={async (v) => {
          const { data, error } = await supabase.from("vehicles").insert({ ...v, dealership_id: dealershipId, created_by: user.id, source: "manual" }).select("id").single();
          if (error) throw new Error(error.code === "23505" ? "A vehicle with this VIN or stock number already exists." : error.message);
          await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: user.id, action: "vehicle.created", entity: "vehicle", entity_id: data.id });
          qc.invalidateQueries({ queryKey: ["vehicles", dealershipId] });
          toast.success("Vehicle added");
          nav({ to: "/d/$dealershipId/inventory/$vehicleId", params: { dealershipId, vehicleId: data.id } });
        }}
      />
    </>
  );
}
