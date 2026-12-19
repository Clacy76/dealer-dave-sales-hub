import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { SalesShell } from "@/components/sales/SalesShell";
import { PartnerDetail } from "@/components/sales/PartnerDetail";
export const Route = createFileRoute("/_authenticated/sales_/partners/$partnerId")({ head: () => pageMeta("DealerIQ Sales — Partner company", "Partner company profile, work contacts and pipeline stage."), component: Page });
function Page() { const { partnerId } = Route.useParams(); return <SalesShell>{(ctx) => <PartnerDetail ctx={ctx} id={partnerId} />}</SalesShell>; }
