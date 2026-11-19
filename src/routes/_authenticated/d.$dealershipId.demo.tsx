import { createFileRoute } from "@tanstack/react-router";
import { useWorkspace } from "@/lib/use-workspace";
import { Denied } from "@/components/WorkspaceShell";
import { DemoInventoryManager } from "@/components/demo/DemoInventoryManager";
import { canManageDemo } from "@/lib/demo/inventory";
export const Route=createFileRoute("/_authenticated/d/$dealershipId/demo")({
  head:()=>({meta:[{title:"Demo Inventory Manager — DealerIQ"},{name:"description",content:"Owner-only browser-isolated inventory and customer journey simulations."},{property:"og:title",content:"Demo Inventory Manager — DealerIQ"},{property:"og:description",content:"Isolated test inventory, QR and D.A.I.V.E. simulations; no live customer capture."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"},{name:"robots",content:"noindex,nofollow"}]}),component:DemoPage,
});
function DemoPage(){const {dealershipId}=Route.useParams();const {roles,user,loading}=useWorkspace(dealershipId);if(loading)return <p role="status">Checking owner access…</p>;if(!canManageDemo(roles))return <Denied message="Demo inventory management is owner-only."/>;return <DemoInventoryManager key={`${user.id}/${dealershipId}`} userId={user.id} dealershipId={dealershipId}/>;}