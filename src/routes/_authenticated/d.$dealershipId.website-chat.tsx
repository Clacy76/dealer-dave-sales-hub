import {createFileRoute} from '@tanstack/react-router';
import {PageHeader} from '@/components/WorkspaceShell';
import {WebsiteChatAnalytics} from '@/components/analytics/WebsiteChatAnalytics';
export const Route=createFileRoute('/_authenticated/d/$dealershipId/website-chat')({head:()=>({meta:[{title:'Website Chat Analytics — DealerIQ'},{name:'description',content:'Your website and QR D.A.I.V.E. chat sessions, turns and handoffs.'},{property:'og:title',content:'Website Chat Analytics — DealerIQ'},{property:'og:description',content:'Your website and QR D.A.I.V.E. chat sessions, turns and handoffs.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:Page});
function Page(){const {dealershipId}=Route.useParams();return <><PageHeader title="Website Chat Analytics" description="Owners and store admins only. Test chats are excluded."/><WebsiteChatAnalytics scope="dealer" dealershipId={dealershipId}/></>;}
