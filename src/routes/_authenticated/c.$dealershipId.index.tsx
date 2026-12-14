import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/c/$dealershipId/leads", params: { dealershipId: params.dealershipId }, replace: true });
  },
  head: () => pageMeta("Leads — DealerIQ Salesperson", "Open your dealership leads in the salesperson workspace."),
  component: () => null,
});
