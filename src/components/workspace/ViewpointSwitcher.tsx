import { Check, ChevronDown, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { VIEWPOINT_LABEL, isManagementView, type Viewpoint } from "@/lib/workspace-viewpoint";
import { cn } from "@/lib/utils";

export type WorkspaceView = { current: Viewpoint; allowed: Viewpoint[]; onSelect: (v: Viewpoint, href?: string) => boolean | void };

/** Shows the active viewpoint and lets the person change it. Only viewpoints their live roles authorize are listed. */
export function ViewpointSwitcher({ view, workspace, className }: { view: WorkspaceView; workspace: string; className?: string }) {
  const label = `${VIEWPOINT_LABEL[view.current]} view`;
  if (view.allowed.length < 2) return <span role="status" aria-label={`Viewing ${workspace} as ${VIEWPOINT_LABEL[view.current]}`} className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-2 text-xs font-semibold", className)}><Eye className="size-4 shrink-0" aria-hidden />{label}</span>;
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="outline" className={cn("min-h-11 gap-1.5 px-2 text-xs font-semibold", className)} aria-label={`Viewing ${workspace} as ${VIEWPOINT_LABEL[view.current]}. Change view`}><Eye className="size-4 shrink-0" aria-hidden />{label}<ChevronDown className="size-3.5 shrink-0" aria-hidden /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-64">
      <DropdownMenuLabel className="break-words">{workspace}</DropdownMenuLabel>
      {view.allowed.map((v) => <DropdownMenuItem key={v} role="menuitemradio" aria-checked={v === view.current} className="min-h-11" onSelect={() => { if (v !== view.current) view.onSelect(v); }}>
        <Check className={cn("size-4", v === view.current ? "opacity-100" : "opacity-0")} aria-hidden />{VIEWPOINT_LABEL[v]} view
      </DropdownMenuItem>)}
      <p className="px-2 py-1.5 text-xs text-muted-foreground">Changes what you see in this tab only. Your roles and permissions stay the same.</p>
    </DropdownMenuContent>
  </DropdownMenu>;
}

/** A management page opened while deliberately in Salesperson view: nothing switches by itself. */
export function ManagementPageNotice({ dealershipId, allowed, onSelect }: { dealershipId: string; allowed: Viewpoint[]; onSelect: WorkspaceView["onSelect"] }) {
  const management = allowed.filter(isManagementView);
  return <section role="status" className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6">
    <h1 className="font-display text-xl font-bold">This page is part of the management workspace</h1>
    <p className="mt-2 text-sm text-muted-foreground">You are in Salesperson view, so it stays closed until you choose to switch. Your roles have not changed.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      {management.map((v) => <Button key={v} className="min-h-11" onClick={() => onSelect(v)}>Switch to {VIEWPOINT_LABEL[v]} view</Button>)}
      <Button asChild variant="outline" className="min-h-11"><a href={`/c/${dealershipId}/leads`}>Stay in Salesperson view</a></Button>
    </div>
  </section>;
}
