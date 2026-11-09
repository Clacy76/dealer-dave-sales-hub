import { Megaphone, Bot } from "lucide-react";
import { PageHeader } from "@/components/WorkspaceShell";
import { PanelPrefsProvider, CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { MarketingChat, MarketingBoards } from "./MarketingStudio";
import { MarketingSettings } from "./MarketingSettings";

export function MarketingWorkspace({ dealershipId }: { dealershipId: string }) {
  const { user, roles } = useWorkspace(dealershipId);
  const manager = isManager(roles);
  return (
    <PanelPrefsProvider userId={user.id}>
      <PageHeader eyebrow="Marketing" title="AI Marketing Studio" description="Draft platform-ready posts and blogs from your real inventory, photos and approved promotions. Nothing posts without approval, and no account is connected for automatic publishing." />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-5">
          <MarketingBoards dealershipId={dealershipId} me={user.id} manager={manager} />
          {manager && <MarketingSettings dealershipId={dealershipId} me={user.id} />}
        </div>
        <div className="min-w-0">
          <CollapsiblePanel id="mkt-chat" title="Dealer Marketing agent" icon={<Bot className="size-4" />} tone="violet" summary="Captions, hashtags, blog drafts and video concepts · labeled AI-generated">
            <MarketingChat dealershipId={dealershipId} />
          </CollapsiblePanel>
        </div>
      </div>
      <span className="sr-only"><Megaphone /></span>
    </PanelPrefsProvider>
  );
}
