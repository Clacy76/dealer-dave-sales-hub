import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { useWorkspace } from "@/lib/use-workspace";
import { AiTeam } from "@/components/assistant/AiTeam";
export const Route = createFileRoute("/_authenticated/d/$dealershipId/ai-team")({
  head: () => pageMeta("AI Team — DealerIQ Dealership", "Open sales assistants, configure D.A.I.V.E. and review AI tool availability and limits."),
  component: Team,
});
function Team() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  return <AiTeam dealershipId={dealershipId} roles={roles}/>;
}