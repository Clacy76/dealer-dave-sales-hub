import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { SalesShell } from "@/components/sales/SalesShell";
import { ProspectDetail } from "@/components/sales/ProspectDetail";
export const Route = createFileRoute("/_authenticated/sales_/prospects/$prospectId")({ head: () => pageMeta("DealerIQ Sales — Prospect", "Prospect timeline, calls, appointments and email drafts."), component: Page });
function Page() { const { prospectId } = Route.useParams(); return <SalesShell>{(ctx) => <ProspectDetail ctx={ctx} id={prospectId} />}</SalesShell>; }
