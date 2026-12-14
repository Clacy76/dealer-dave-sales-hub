import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { SalesShell } from "@/components/sales/SalesShell";
import { ProspectList } from "@/components/sales/ProspectList";
import { parseSalesListSearch } from "@/lib/sales/list-session";
export const Route = createFileRoute("/_authenticated/sales")({ validateSearch: parseSalesListSearch, head: () => pageMeta("DealerIQ Sales — Prospects", "Internal CRM for DealerIQ's team selling to dealerships."), component: Page });
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <SalesShell>{(ctx) => <ProspectList ctx={ctx} listSearch={search} onSearchChange={(next) => void navigate({ search: next, replace: true })} />}</SalesShell>;
}
