import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { SalesShell } from "@/components/sales/SalesShell";
import { ProspectList } from "@/components/sales/ProspectList";
export const Route = createFileRoute("/_authenticated/sales")({ head: () => pageMeta("DealerIQ Sales — Prospects", "Internal CRM for DealerIQ's team selling to dealerships."), component: () => <SalesShell>{(ctx) => <ProspectList ctx={ctx} />}</SalesShell> });
