import { RequireTwoStep } from "@/components/security/RequireTwoStep";
import { createFileRoute } from "@tanstack/react-router";
import { AdminAccess } from "@/components/admin/AdminAccess";
import { pageMeta } from "@/lib/route-meta";
export const Route=createFileRoute("/_authenticated/super-admin_/admins")({head:()=>pageMeta("Administrator Access — DealerIQ Corporate","List, grant, invite and revoke platform administrators."),component:()=><RequireTwoStep><AdminAccess/></RequireTwoStep>});
