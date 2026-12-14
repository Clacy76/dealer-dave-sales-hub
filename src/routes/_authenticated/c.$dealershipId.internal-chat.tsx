import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { InternalChatPage } from "@/components/workspace/InternalChatPage";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/internal-chat")({
  head: () => pageMeta("Internal Chat — DealerIQ Salesperson", "Private dealership team messages within the salesperson workspace."),
  validateSearch: (search: Record<string, unknown>): { thread?: string } => typeof search["thread"] === "string" ? { thread: search["thread"] } : {},
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const { thread } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <InternalChatPage dealershipId={dealershipId} thread={thread} onSelect={id => navigate({ search: id ? { thread: id } : {} })} />;
}
