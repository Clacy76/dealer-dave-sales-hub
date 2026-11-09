import { Link } from "@tanstack/react-router";
import { ArrowUpRight, UsersRound, MessageSquare, Sparkles, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useOpenTeamAgent } from "./AssistantDock";
import { canManageTeam, teamForRoles, type TeamTool } from "@/lib/agents/team";
import davePortrait from "@/assets/ai-portrait-dave.jpg";
import closerPortrait from "@/assets/ai-portrait-closer.jpg";
import relayPortrait from "@/assets/ai-portrait-relay.jpg";
import deskPortrait from "@/assets/ai-portrait-desk.jpg";
import marketingPortrait from "@/assets/ai-portrait-marketing.jpg";

const PORTRAITS: Record<string, string> = { dave: davePortrait, sales: closerPortrait, bdc: relayPortrait, desk: deskPortrait, marketing: marketingPortrait };

export function AiTeam({ dealershipId, roles, compact = false }: { dealershipId: string; roles: string[]; compact?: boolean }) {
  const tools = teamForRoles(roles);
  const open = useOpenTeamAgent();
  const manager = canManageTeam(roles);
  const visible = compact ? tools.filter(a => a.status !== "Disabled" && a.status !== "Coming soon") : tools;
  function command(tool: TeamTool) {
    if (tool.agent) return <Button variant="outline" size="sm" disabled={!open} onClick={() => { if (tool.agent) open?.(tool.agent); }} aria-label={`Open ${tool.name}`}><MessageSquare className="size-4"/>Open</Button>;
    const to = tool.destination === "dave" ? "/d/$dealershipId/dave" : tool.destination === "follow-up" ? "/d/$dealershipId/follow-up" : manager ? "/d/$dealershipId/marketing" : "/c/$dealershipId/marketing";
    return <Button asChild variant="outline" size="sm"><Link to={to} params={{ dealershipId }} aria-label={`${tool.destination === "dave" ? "Configure" : "Open"} ${tool.name}`}><ArrowUpRight className="size-4"/>{tool.destination === "dave" ? "Configure" : "Open"}</Link></Button>;
  }
  if (compact) return <section aria-label="Your AI Team" className="ai-team-section overflow-hidden border-y border-border">
    <header className="ai-team-heading flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold"><UsersRound className="size-5"/>Your AI Team</h2>
      <span className="text-xs">Illustrated AI identities · Not real staff</span>
    </header>
    <div role="group" aria-label="Open an AI teammate" className="ai-portrait-row flex gap-3 overflow-x-auto px-4 py-4">
      {visible.map(tool => {
        const body = <><img src={PORTRAITS[tool.id]} alt="" loading="lazy" width={256} height={256} className={tool.id === "dave" ? "ai-portrait ai-portrait-flagship" : "ai-portrait"}/><span className="block text-sm font-bold">{tool.id === "marketing" ? "Marketing" : tool.name}</span><span className="block text-[11px] text-muted-foreground">{tool.id === "dave" ? "Sales agent studio" : tool.id === "marketing" ? "Marketing drafts" : tool.role}</span><span className="block text-[10px] font-medium text-primary">{tool.id === "dave" ? "Studio ready · Live paused" : tool.id === "marketing" ? "Ready · Drafts only" : tool.status}</span></>;
        const classes = "ai-portrait-control h-auto min-w-32 flex-1 shrink-0 flex-col gap-1.5 whitespace-normal rounded-md px-2 py-2 text-center";
        if (tool.agent) return <Button key={tool.id} variant="ghost" className={classes} disabled={!open} aria-label={`Open ${tool.name}`} onClick={() => { if (tool.agent) open?.(tool.agent); }}>{body}</Button>;
        return <Button key={tool.id} asChild variant="ghost" className={classes}><Link aria-label={`Open ${tool.name}`} to={tool.destination === "dave" ? "/d/$dealershipId/dave" : manager ? "/d/$dealershipId/marketing" : "/c/$dealershipId/marketing"} params={{ dealershipId }}>{body}</Link></Button>;
      })}
    </div>
  </section>;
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