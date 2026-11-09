import { createFileRoute } from "@tanstack/react-router";
import { RenquestConnection } from "@/components/admin/RenquestConnection";
import { pageMeta } from "@/lib/route-meta";
export const Route = createFileRoute("/_authenticated/super-admin_/renquest")({ head: () => pageMeta("Command Center Connection — DealerIQ Corporate", "Status and setup of the Renquest Command Center connection."), component: RenquestConnection });
