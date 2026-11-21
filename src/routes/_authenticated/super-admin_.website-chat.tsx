import {createFileRoute} from '@tanstack/react-router';
import {RequireTwoStep} from '@/components/security/RequireTwoStep';
import {WorkspaceShell,PageHeader} from '@/components/WorkspaceShell';
import {ADMIN_NAV} from '@/lib/admin/admin-access';
import {WebsiteChatAnalytics} from '@/components/analytics/WebsiteChatAnalytics';
export const Route=createFileRoute('/_authenticated/super-admin_/website-chat')({head:()=>({meta:[{title:'Website Chat Analytics — DealerIQ Corporate'},{name:'description',content:'Website and QR chat sessions, turns and handoffs across dealerships.'},{property:'og:title',content:'Website Chat Analytics — DealerIQ Corporate'},{property:'og:description',content:'Website and QR chat sessions, turns and handoffs across dealerships.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:()=><RequireTwoStep><WorkspaceShell title="DealerIQ Corporate" subtitle="Super administrator" nav={ADMIN_NAV}><PageHeader title="Website Chat Analytics" description="D.A.I.V.E. chat sessions by dealership and source. Test chats are excluded."/><WebsiteChatAnalytics scope="platform"/></WorkspaceShell></RequireTwoStep>});
