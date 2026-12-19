import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { SalesShell } from "@/components/sales/SalesShell";
import { CampaignList } from "@/components/sales/CampaignList";
export const Route = createFileRoute("/_authenticated/sales_/campaigns")({ head: () => pageMeta("DealerIQ Sales — Campaigns", "Draft, review and simulate partner outreach campaigns."), component: () => <SalesShell>{(ctx) => <CampaignList ctx={ctx} />}</SalesShell> });
