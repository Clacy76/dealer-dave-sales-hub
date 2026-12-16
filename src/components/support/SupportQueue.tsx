import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Siren } from "lucide-react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CATEGORIES, PRIORITIES, isUrgentActive, label, queueQuery, supportAlertsQuery, supportError, ticketLabel, when, type QueueFilters } from "@/lib/support/support";
import { PriorityBadge, StatusBadge, TicketThread } from "./TicketThread";

const field = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground";
const STATUS_FILTERS = { active: "Open & In Progress", open: "Open", in_progress: "In Progress", resolved: "Resolved", all: "All statuses" } as const;

/** DealerIQ Support queue across every store. Reads and actions are re-authorized in the database on each call. */
export function SupportQueue({ userId, ticket, onSelect }: { userId: string; ticket: string | undefined; onSelect: (id: string | undefined) => void }) {
  const [filters, setFilters] = useState<QueueFilters>({ status: "active", priority: "all", store: "all" });
  const q = useQuery(queueQuery(userId, filters));
  const alerts = useQuery(supportAlertsQuery(userId, "staff"));
  if (q.isError) return <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm">{/two-step|administrator/i.test(q.error.message) ? "Support tickets need a verified platform administrator session with two-step verification." : supportError(q.error.message)}</p>;
  const data = q.data;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <section aria-label="Ticket queue" className={cn("space-y-3", ticket && "hidden lg:block")}>
        <p role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span><b>{alerts.data?.unread ?? 0}</b> unread</span><span><b>{data?.active ?? "–"}</b> open or in progress</span>
          {(data?.urgent_active ?? 0) > 0 && <span className="flex items-center gap-1 font-semibold text-destructive"><Siren className="size-4" />{data?.urgent_active} urgent</span>}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1"><Label htmlFor="q-status" className="text-xs">Status</Label><select id="q-status" className={field} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as QueueFilters["status"] })}>{Object.entries(STATUS_FILTERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="space-y-1"><Label htmlFor="q-priority" className="text-xs">Priority</Label><select id="q-priority" className={field} value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value as QueueFilters["priority"] })}><option value="all">All priorities</option>{Object.entries(PRIORITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="col-span-2 space-y-1"><Label htmlFor="q-store" className="text-xs">Dealership</Label><select id="q-store" className={field} value={filters.store} onChange={(e) => setFilters({ ...filters, store: e.target.value })}><option value="all">All dealerships</option>{(data?.stores ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        </div>
        {q.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading tickets…</p> : data && data.items.length === 0 ? <p className="rounded-xl border p-4 text-sm text-muted-foreground">No tickets match these filters.</p> : (
          <ul aria-label="Tickets" className="space-y-2">
            {data?.items.map((t) => (
              <li key={t.id}>
                <button onClick={() => onSelect(t.id)} aria-current={ticket === t.id ? "true" : undefined}
                  className={cn("w-full rounded-xl border p-3 text-start hover:bg-muted/50", isUrgentActive(t) ? "border-destructive/70 bg-destructive/5" : t.unread > 0 && "border-primary/50 bg-primary/5", ticket === t.id && "ring-2 ring-primary")}>
                  <span className="flex flex-wrap items-center gap-2">
                    {t.unread > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold leading-5 text-primary-foreground" aria-label={`${t.unread} unread`}>{t.unread}</span>}
                    <span className="font-mono text-xs font-semibold">{ticketLabel(t.ticket_number)}</span><StatusBadge status={t.status} /><PriorityBadge priority={t.priority} status={t.status} />
                  </span>
                  <span className="mt-1 block truncate text-sm font-semibold">{t.subject}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t.dealership_name} · {t.reporter_name ?? t.reporter_email ?? "Reporter"} · {label(CATEGORIES, t.category)}</span>
                  <span className="text-xs text-muted-foreground">Updated {when(t.last_activity_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {data && data.matching > data.items.length && <p className="text-xs text-muted-foreground">Showing the first {data.items.length} of {data.matching} matching tickets. Narrow the filters to see the rest.</p>}
      </section>
      <section aria-label="Selected ticket" className={cn(!ticket && "hidden lg:block")}>
        {ticket ? <TicketThread key={ticket} userId={userId} ticketId={ticket} onBack={() => onSelect(undefined)} /> : <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">Select a ticket to read it, reply, or change its status.</p>}
      </section>
    </div>
  );
}
