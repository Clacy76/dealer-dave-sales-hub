import { Link } from "@tanstack/react-router";
import { ArrowUpRight, UsersRound, MessageSquare, Sparkles, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useOpenTeamAgent } from "./AssistantDock";
import { canManageTeam, teamForRoles, type TeamTool } from "@/lib/agents/team";

export function AiTeam({ dealershipId, roles, compact = false }: { dealershipId: string; roles: string[]; compact?: boolean }) {
  const tools = teamForRoles(roles);
  const open = useOpenTeamAgent();
  const manager = canManageTeam(roles);
  const visible = compact ? tools.filter(a => ["dave", "sales", "bdc", "marketing"].includes(a.id)) : tools;
  function command(tool: TeamTool) {
    if (tool.agent) return <Button variant="outline" size="sm" disabled={!open} onClick={() => { if (tool.agent) open?.(tool.agent); }} aria-label={`Open ${tool.name}`}><MessageSquare className="size-4"/>Open</Button>;
    const to = tool.destination === "dave" ? "/d/$dealershipId/dave" : tool.destination === "follow-up" ? "/d/$dealershipId/follow-up" : manager ? "/d/$dealershipId/marketing" : "/c/$dealershipId/marketing";
    return <Button asChild variant="outline" size="sm"><Link to={to} params={{ dealershipId }} aria-label={`${tool.destination === "dave" ? "Configure" : "Open"} ${tool.name}`}><ArrowUpRight className="size-4"/>{tool.destination === "dave" ? "Configure" : "Open"}</Link></Button>;
  }
  return <section aria-label="Meet Your AI Team" className="ai-team-section overflow-hidden border-y border-border">
    <header className="ai-team-heading flex flex-wrap items-center justify-between gap-3 px-4 py-4">
      <div className="flex items-center gap-3"><UsersRound className="size-6 shrink-0"/><div><h2 className="font-display text-lg font-bold">Meet Your AI Team</h2><p className="text-xs">Sales support · Human-led decisions</p></div></div>
      {compact && <Button asChild size="sm" variant="secondary"><Link to={manager ? "/d/$dealershipId/ai-team" : "/c/$dealershipId/ai-team"} params={{ dealershipId }}><UsersRound className="size-4"/>AI Team</Link></Button>}
    </header>
    <div className="grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0">
      {visible.map(tool => <article key={tool.id} className="min-w-0 border-b border-border px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-primary"/>{tool.name}</h3><Badge variant="secondary">{tool.status}{tool.id === "marketing" ? " · Drafts" : ""}</Badge></div>
        <p className="mt-1 text-sm font-medium text-primary">{tool.role}</p>
        {!compact && <p className="mt-2 text-sm text-muted-foreground">{tool.detail}</p>}
        <div className="mt-3">{command(tool)}</div>
      </article>)}
    </div>
    <details className="px-4 py-4"><summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><SlidersHorizontal className="size-4"/>Usage, limits & availability</summary>
      <div className="mt-3 space-y-2 text-sm text-muted-foreground">
        <p>AI usage and spend: unavailable. No measured monthly quota or spend ceiling is configured; this is not unlimited access.</p>
        <p>Voice, credit submission and automated SMS/email are not live. Service and finance specialist agents are not available.</p>
        {manager && <p>Dave configuration and marketing rules are available in their studios. Dealer-wide switches, agent permission editing and corporate-enforced budgets remain blocked pending isolated, audited controls.</p>}
        <p>Ready means the in-app tool is available; it does not enable customer-facing publishing or outbound delivery. Subscription entitlements are not yet configured.</p>
      </div>
    </details>
  </section>;
}