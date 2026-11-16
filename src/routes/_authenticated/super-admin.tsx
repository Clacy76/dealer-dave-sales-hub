import { RequireTwoStep } from "@/components/security/RequireTwoStep";
import { createFileRoute } from "@tanstack/react-router";
import { CorporateConsole } from "@/components/admin/CorporateConsole";
import { pageMeta } from "@/lib/route-meta";
export const Route=createFileRoute("/_authenticated/super-admin")({head:()=>pageMeta("Corporate Super Admin — DealerIQ 2.0","Verified platform-only staging controls, dealership directory and security readiness."),component:()=><RequireTwoStep><CorporateConsole/></RequireTwoStep>});