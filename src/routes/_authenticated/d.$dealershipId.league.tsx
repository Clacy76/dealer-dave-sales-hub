import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { Ballpark } from "@/components/league/Ballpark";
import { leagueSearch } from "@/lib/league/rules";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/league")({
  head: () => pageMeta("Baseball Sales League — DealerIQ", "This week's sales matchups, line score and league standings for your dealership."),
  validateSearch: leagueSearch,
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  // Checked again here: the router also hands down address values the validator did not return.
  const search = leagueSearch(Route.useSearch());
  const navigate = Route.useNavigate();
  return <Ballpark dealershipId={dealershipId} scope="d" search={search} onSearch={(next) => void navigate({ to: ".", search: next })} back={{ to: "/d/$dealershipId", label: "Back to Sales Tower" }} />;
}
