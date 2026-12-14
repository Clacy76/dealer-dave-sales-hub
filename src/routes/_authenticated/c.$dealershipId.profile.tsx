import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { ProfilePage } from "@/components/cards/ProfilePage";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/profile")({
  head: () => pageMeta("My Profile & Card — DealerIQ", "Your photo, contact details and shareable digital business card."),
  component: ConsultantProfile,
});

function ConsultantProfile() {
  const { dealershipId } = Route.useParams();
  return <ProfilePage dealershipId={dealershipId} />;
}
