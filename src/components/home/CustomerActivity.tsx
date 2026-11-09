import { useT } from "@/lib/i18n";
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { alertsQuery } from "@/lib/alerts/alerts";
import { mergeActivity, needsMe, type ActivityItem, type ActivityKind, type HandoffRow } from "@/lib/crm/activity-queue";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FILTERS: [ActivityKind | "all", string][] = [["all", "All"], ["handoff", "Handoffs"], ["message", "Chats"], ["lead", "Leads"], ["other", "Other"]];
const ago = (iso: string, now: number) => { const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000)); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };

/** One deduplicated stream of handoffs + alerts. `full` renders the View All page body. */
export function CustomerActivity({ dealershipId, me, queue, now, full = false, onPreview, previewId }: { dealershipId: string; me: string; queue: HandoffRow[]; now: number; full?: boolean; onPreview?: (conversationId: string) => void; previewId?: string | null }) {
  const t = useT();
  const alerts = useQuery(alertsQuery(dealershipId));
  const qc = useQueryClient(); const navigate = useNavigate();
  const [filter, setFilter] = useState<ActivityKind | "all">("all");
  const items = mergeActivity(queue, alerts.data?.items ?? [], me, now);
  const shown = items.filter((i) => filter === "all" || i.kind === filter);
  const count = needsMe(items);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["alerts", dealershipId] }); qc.invalidateQueries({ queryKey: ["calm-home"] }); qc.invalidateQueries({ queryKey: ["activity-queue"] }); };

  const act = async (i: ActivityItem) => {
    const a = i.action;
    if (a.type === "claim") { const { error } = await supabase.rpc("claim_handoff", { _conversation_id: a.conversationId }); if (error) { toast.error(error.message); return; } toast.success("Claimed — it's yours"); refresh(); return; }
    if (a.type === "ack") { navigate({ to: "/c/$dealershipId/handoffs", params: { dealershipId } }); return; }
    const { error } = await supabase.rpc("alerts_mark_read", { _d: dealershipId, _ids: [a.alertId] }); if (error) toast.error(error.message);
    refresh(); if (a.link) navigate({ to: a.link });
  };

  const list = (
    <>
      {full && (
        <div role="group" aria-label="Filter activity" className="mb-3 flex flex-wrap gap-1">
          {FILTERS.map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={cn("min-h-9 rounded-full px-3 text-xs font-medium", filter === k ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>{l}</button>)}
        </div>
      )}
      <ul className="space-y-2">
        {(full ? shown : shown.slice(0, 3)).map((i) => (
          <li key={i.key} className={cn("flex items-center gap-3 border-b py-3", onPreview && i.action.type !== "open" && previewId === i.action.conversationId && "rounded-md bg-accent/50 px-2")}>
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", i.urgent ? "bg-destructive" : i.unread ? "bg-primary" : "bg-muted-foreground/30")} />
            {(() => { const body = <><p className="text-sm font-medium">{i.title}{i.urgent && <span className="sr-only"> (overdue)</span>}</p><p className="mt-1 text-xs text-muted-foreground">{i.detail ? `${i.detail} · ` : ""}{ago(i.at, now)}</p></>;
              const a = i.action;
              return onPreview && a.type !== "open"
                ? <button type="button" aria-pressed={previewId === a.conversationId} aria-label={`Show ${i.title} vehicle in spotlight`} onClick={() => onPreview(a.conversationId)} className="min-w-0 flex-1 text-left">{body}</button>
                : <div className="min-w-0 flex-1">{body}</div>; })()}
            <Button size="sm" variant={i.action.type === "claim" ? "default" : "ghost"} className="min-h-11 shrink-0" onClick={() => act(i)}>
              {i.action.type === "claim" ? "Claim" : i.action.type === "ack" ? "Acknowledge" : "Open"}
            </Button>
          </li>
        ))}
        {!shown.length && <li className="py-3 text-sm text-muted-foreground">{alerts.isLoading ? "Loading…" : "Nothing new. Nice."}</li>}
      </ul>
    </>
  );
  if (full) return list;

  return (
    <CollapsiblePanel id="home4-customer-activity" title={t("home.activity")} icon={<Activity className="size-4" />} tone="teal" defaultOpen
      summary={count ? `${count} need you · ${items.length} total` : "All caught up"}>
      {list}
      <Link to="/c/$dealershipId/notifications" params={{ dealershipId }} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary">{t("home.viewAll")} <ArrowRight className="size-4" /></Link>
    </CollapsiblePanel>
  );
}
