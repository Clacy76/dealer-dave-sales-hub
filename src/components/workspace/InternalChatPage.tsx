import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { StaffChat } from "@/components/team/StaffChat";

export function InternalChatPage({ dealershipId, thread, onSelect }: { dealershipId: string; thread?: string | undefined; onSelect: (thread?: string) => void }) {
  const { user, roles } = useWorkspace(dealershipId);
  return <StaffChat dealershipId={dealershipId} me={user.id} manager={isManager(roles)} selected={thread} onSelect={onSelect} />;
}
