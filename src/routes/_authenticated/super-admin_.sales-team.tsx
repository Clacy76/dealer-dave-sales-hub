import { createFileRoute } from "@tanstack/react-router";
import { RequireTwoStep } from "@/components/security/RequireTwoStep";
import { SalesTeamAccess } from "@/components/admin/SalesTeamAccess";
import { pageMeta } from "@/lib/route-meta";
export const Route = createFileRoute("/_authenticated/super-admin_/sales-team")({ head: () => pageMeta("DealerIQ Sales Team — DealerIQ Corporate", "Grant and revoke access to the internal DealerIQ Sales CRM."), component: () => <RequireTwoStep><SalesTeamAccess /></RequireTwoStep> });
