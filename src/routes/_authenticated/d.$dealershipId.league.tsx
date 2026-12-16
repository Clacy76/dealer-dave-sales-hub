import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { Ballpark } from "@/components/league/Ballpark";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/league")({
  head: () => pageMeta("Baseball Sales League — DealerIQ", "This week's sales matchups, line score and league standings for your dealership."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  return <Ballpark dealershipId={dealershipId} back={{ to: "/d/$dealershipId", label: "Back to Sales Tower" }} />;
}
