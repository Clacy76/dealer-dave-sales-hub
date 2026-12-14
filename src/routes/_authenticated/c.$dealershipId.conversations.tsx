import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { ConversationsPage } from "@/components/workspace/ConversationsPage";
import { sessionSearch } from "@/lib/crm/session-navigation";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/conversations")({
  head: () => pageMeta("Conversations — DealerIQ Salesperson", "Work authorized customer conversations while retaining the salesperson workspace."),
  validateSearch: (search: Record<string, unknown>) => ({ ...sessionSearch(search), ...(typeof search["conversation"] === "string" && /^[0-9a-f-]{36}$/i.test(search["conversation"]) ? { conversation: search["conversation"] } : {}) }),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const search = Route.useSearch();
  return <ConversationsPage dealershipId={dealershipId} search={search} scope="c" />;
}
