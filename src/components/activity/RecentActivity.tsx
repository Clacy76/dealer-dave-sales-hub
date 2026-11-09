import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { History, ArrowRight } from "lucide-react";
import { auditQuery } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { activityLabel } from "@/lib/activity";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";

const LATEST = 5;
const ago = (s: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Compact, collapsed-by-default activity card: latest 5 only; full history lives on its own page. */
export function RecentActivity({ dealershipId, userId, mine = false, panelId = "recent-activity", limit = LATEST }: { dealershipId: string; userId: string; mine?: boolean; panelId?: string; limit?: number }) {
  const audit = useQuery(mine ? {
    queryKey: ["audit-mine", dealershipId, userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("audit_events").select("id, action, entity, details, created_at").eq("dealership_id", dealershipId).eq("actor_id", userId).order("created_at", { ascending: false }).limit(20);
      if (error) throw error; return data ?? [];
    },
  } : auditQuery(dealershipId));
  const rows = audit.data ?? [];
  const today = rows.filter((a) => new Date(a.created_at).toDateString() === new Date().toDateString()).length;
  const latest = rows[0];
  const summary = audit.isLoading ? "Loading…" : rows.length === 0 ? "No activity yet"
    : `${today >= rows.length && rows.length >= 20 ? "20+" : today} today · latest: ${activityLabel(latest!.action)} (${ago(latest!.created_at)})`;
  return (
    <PanelPrefsProvider userId={userId}>
      <CollapsiblePanel id={panelId} title={mine ? "Recent Activity" : "Recent activity"} icon={<History className="size-4" />} tone="teal" defaultOpen={false} summary={summary}
        action={<Link to="/d/$dealershipId/activity" params={{ dealershipId }} className="hidden items-center gap-1 min-h-11 rounded-md px-2 text-xs font-semibold text-primary hover:bg-muted sm:inline-flex">View all <ArrowRight className="size-3" /></Link>}>
        <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border" aria-label={`Latest ${limit} activity events`}>
          {rows.length === 0 && <li className="p-3 text-sm text-muted-foreground">No activity yet.</li>}
          {rows.slice(0, limit).map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <span className="min-w-0 truncate font-medium">{activityLabel(a.action)}</span>
              <time dateTime={a.created_at} className="shrink-0 text-xs text-muted-foreground">{ago(a.created_at)}</time>
            </li>
          ))}
        </ul>
        <Link to="/d/$dealershipId/activity" params={{ dealershipId }} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline">View all activity <ArrowRight className="size-4" /></Link>
      </CollapsiblePanel>
    </PanelPrefsProvider>
  );
}
