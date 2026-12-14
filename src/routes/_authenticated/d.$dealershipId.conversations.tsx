import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { ConversationsPage } from "@/components/workspace/ConversationsPage";
import { sessionSearch } from "@/lib/crm/session-navigation";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/conversations")({
  head: () => pageMeta("Conversations — DealerIQ Sales Hub", "Customer conversation inbox with history, notes and staff takeover."),
  validateSearch: (search: Record<string, unknown>) => ({ ...sessionSearch(search), ...(typeof search["conversation"] === "string" && /^[0-9a-f-]{36}$/i.test(search["conversation"]) ? { conversation: search["conversation"] } : {}) }),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const search = Route.useSearch();
  return <ConversationsPage dealershipId={dealershipId} search={search} />;
}
