import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { SalesShell } from "@/components/sales/SalesShell";
import { CampaignDetail } from "@/components/sales/CampaignDetail";
export const Route = createFileRoute("/_authenticated/sales_/campaigns_/$campaignId")({ head: () => pageMeta("DealerIQ Sales — Campaign", "Campaign audience, message, manager review and simulation."), component: Page });
function Page() { const { campaignId } = Route.useParams(); return <SalesShell>{(ctx) => <CampaignDetail ctx={ctx} id={campaignId} />}</SalesShell>; }
