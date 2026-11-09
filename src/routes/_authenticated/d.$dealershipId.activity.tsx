import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { activityLabel, pageRange, PAGE_SIZE } from "@/lib/activity";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/activity")({
  head: () => pageMeta("Activity history — DealerIQ", "Full, filterable history of dealership activity."),
  component: ActivityHistory,
});

function ActivityHistory() {
  const { dealershipId } = Route.useParams();
  const { roles, user } = useWorkspace(dealershipId);
  const manager = isManager(roles);
  const [page, setPage] = useState(0); const [search, setSearch] = useState(""); const [since, setSince] = useState("");
  const q = useQuery({
    queryKey: ["activity", dealershipId, manager, page, search, since],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [from, to] = pageRange(page);
      let r = supabase.from("audit_events").select("id, action, entity, created_at", { count: "exact" }).eq("dealership_id", dealershipId).order("created_at", { ascending: false }).range(from, to);
      if (!manager) r = r.eq("actor_id", user.id); // salespeople see only their own actions (also enforced by RLS)
      if (search.trim()) r = r.ilike("action", `%${search.trim().replace(/[%_]/g, "")}%`);
      if (since) r = r.gte("created_at", new Date(since).toISOString());
      const { data, error, count } = await r; if (error) throw error;
      return { rows: data ?? [], total: count ?? 0 };
    },
  });
  const total = q.data?.total ?? 0; const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <>
      <PageHeader eyebrow={manager ? "Dealership" : "Just you"} title={manager ? "Activity history" : "My activity history"} description={`${total} event${total === 1 ? "" : "s"}`} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div><Label htmlFor="act-s" className="text-xs">Search action</Label><Input id="act-s" value={search} placeholder="e.g. handoff, paperwork" onChange={(e) => { setSearch(e.target.value); setPage(0); }} /></div>
        <div><Label htmlFor="act-d" className="text-xs">Since</Label><Input id="act-d" type="date" value={since} onChange={(e) => { setSince(e.target.value); setPage(0); }} /></div>
      </div>
      <ul className="divide-y rounded-2xl border bg-card shadow-card">
        {q.isLoading && <li className="p-4 text-sm text-muted-foreground">Loading…</li>}
        {q.data?.rows.length === 0 && <li className="p-4 text-sm text-muted-foreground">No matching activity.</li>}
        {q.data?.rows.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
            <span className="font-medium">{activityLabel(a.action)}{a.entity && <span className="ml-2 text-xs text-muted-foreground">{a.entity.replace(/_/g, " ")}</span>}</span>
            <time dateTime={a.created_at} className="text-muted-foreground">{new Date(a.created_at).toLocaleString()}</time>
          </li>
        ))}
      </ul>
      <nav aria-label="Activity pages" className="mt-4 flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
        <span className="text-sm text-muted-foreground" aria-live="polite">Page {page + 1} of {pages}</span>
        <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button>
      </nav>
    </>
  );
}
