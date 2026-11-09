import { Link } from "@tanstack/react-router";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AttentionItem } from "@/lib/agents/attention";
import { AskAssistantButton } from "./AssistantDock";
export function AttentionList({ items, dealershipId, manager, limited, failed, refresh, close }: { items: AttentionItem[]; dealershipId: string; manager: boolean; limited: boolean; failed: boolean; refresh: () => void; close: () => void }) {
  return <section aria-label="Unresolved priorities" className="space-y-3">
    <div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">Needs attention · {items.length}{limited ? "+" : ""}</h3><p className="text-xs text-muted-foreground">{manager ? "Dealership oversight" : "Your assigned work & visible handoffs"} · Opening does not resolve work.</p></div><Button variant="ghost" size="icon" onClick={refresh} aria-label="Refresh priorities"><RefreshCw className="size-4"/></Button></div>
    {failed && <p role="alert" className="text-sm text-destructive">Could not verify the latest state. Previously loaded priorities remain visible.</p>}
    {!items.length && !failed && <p className="text-sm text-muted-foreground">No unresolved priorities in the checked records.</p>}
    <ol className="divide-y divide-border">{items.map(item => <li key={item.key} data-tier={item.tier} className="assistant-priority space-y-2 py-3 pl-3">
      <div className="flex items-start justify-between gap-3"><h4 className="break-words text-sm font-semibold">{item.title}</h4><span className="shrink-0 text-xs font-semibold capitalize">{item.tier}</span></div>
      <p className="text-sm">{item.reason}</p><p className="break-words text-xs text-muted-foreground">{item.context}{manager && <span> · {item.assignedTo ? "Assigned teammate" : "Unassigned"}</span>}</p>
      <p className="text-xs">{item.kind === "handoff" ? "Response due" : item.kind === "post" ? "Planned posting time" : "Due"}: <time dateTime={item.due}>{new Date(item.due).toLocaleString()}</time></p>
      <p className="text-xs text-muted-foreground">Record {item.id.slice(0, 8)}</p>
      <div className="flex flex-wrap gap-2">
        {item.kind === "handoff" ? <Button asChild size="sm" variant="outline"><Link to="/d/$dealershipId/conversations" params={{ dealershipId }} search={{ conversation: item.id }}>Help me do it<ArrowUpRight className="size-4"/></Link></Button> : item.kind === "post" ? <Button asChild size="sm" variant="outline"><Link to="/c/$dealershipId/marketing" params={{ dealershipId }}>Help me review it<ArrowUpRight className="size-4"/></Link></Button> : <Button asChild size="sm" variant="outline"><Link to="/c/$dealershipId/workspace" params={{ dealershipId }}>Help me do it<ArrowUpRight className="size-4"/></Link></Button>}
        {(item.customerId || item.kind === "appointment") && <div onClick={close}><AskAssistantButton label="Help me plan the next action" focus={item.kind === "appointment" ? { type: "appointment", id: item.id, label: item.context } : { type: "lead", ...(item.customerId ? { id: item.customerId } : {}), label: item.context }}/></div>}
      </div>
    </li>)}</ol>
    {limited && <p className="text-xs text-muted-foreground">Bounded results; open the full workspace for additional records.</p>}
    <p className="text-xs text-muted-foreground">Snooze is unavailable: no authorized per-task snooze policy is configured. Unresolved work stays lit until its saved state changes.</p>
  </section>;
}