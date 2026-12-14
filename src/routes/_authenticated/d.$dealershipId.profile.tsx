import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { ProfilePage } from "@/components/cards/ProfilePage";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/profile")({
  head: () => pageMeta("My Profile & Card — DealerIQ", "Manage your dealership profile, team cards and lanyards without leaving the management workspace."),
  component: ManagementProfile,
});

function ManagementProfile() {
  const { dealershipId } = Route.useParams();
  return <ProfilePage dealershipId={dealershipId} />;
}
