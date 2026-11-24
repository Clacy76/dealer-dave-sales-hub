import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { SalesShell } from "@/components/sales/SalesShell";
import { SalesCalendar } from "@/components/sales/SalesCalendar";
export const Route = createFileRoute("/_authenticated/sales_/calendar")({ head: () => pageMeta("DealerIQ Sales — Calendar", "Internal demos, callbacks and meetings for the DealerIQ sales team."), component: () => <SalesShell>{(ctx) => <SalesCalendar ctx={ctx} />}</SalesShell> });
