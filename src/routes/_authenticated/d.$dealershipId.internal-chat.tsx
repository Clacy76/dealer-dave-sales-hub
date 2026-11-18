import { createFileRoute } from '@tanstack/react-router';
import { pageMeta } from '@/lib/route-meta';
import { useWorkspace } from '@/lib/use-workspace';
import { isManager } from '@/lib/modules';
import { StaffChat } from '@/components/team/StaffChat';
export const Route=createFileRoute('/_authenticated/d/$dealershipId/internal-chat')({
 head:()=>pageMeta('Internal Chat — DealerIQ Team','Private dealership team messages and sales meeting conversations.'),
 validateSearch:(search:Record<string,unknown>):{thread?:string}=>typeof search['thread']==='string' ? {thread:search['thread']} : {},
 component:Chat,
});
function Chat(){const {dealershipId}=Route.useParams();const {thread}=Route.useSearch();const navigate=Route.useNavigate();const {user,roles}=useWorkspace(dealershipId);return <StaffChat dealershipId={dealershipId} me={user.id} manager={isManager(roles)} selected={thread} onSelect={id=>navigate({search:id ? {thread:id} : {}})}/>;}