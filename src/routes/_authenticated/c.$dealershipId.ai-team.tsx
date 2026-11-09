import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { useWorkspace } from "@/lib/use-workspace";
import { AiTeam } from "@/components/assistant/AiTeam";
export const Route = createFileRoute("/_authenticated/c/$dealershipId/ai-team")({
  head: () => pageMeta("My AI Team — DealerIQ Sales", "Role-scoped sales copilot, BDC support and marketing draft tools."),
  component: Team,
});
function Team() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  return <AiTeam dealershipId={dealershipId} roles={roles}/>;
}