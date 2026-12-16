import { useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { badgeText } from "@/lib/alerts/alerts";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { supportAlertsQuery, when } from "@/lib/support/support";
import { OPEN_TICKET_EVENT } from "./SupportHelp";

/** One live subscription per signed-in person to their own stored support alerts; rows are refetched under their permissions. */
export function useSupportRealtime(userId: string | undefined) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    if (!userId) return;
    const channel = supabase.channel(`support-alerts-${userId}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_alerts", filter: `user_id=eq.${userId}` }, (payload) => {
        void qc.invalidateQueries({ queryKey: ["support", userId] });
        const row = payload.new as { title?: unknown; body?: unknown; audience?: unknown; ticket_id?: unknown; priority?: unknown };
        if (typeof row.title !== "string" || typeof row.ticket_id !== "string") return;
        const ticket = row.ticket_id;
        const action = { label: "Open", onClick: () => { if (row.audience === "staff") void navigate({ to: "/super-admin/support", search: { ticket } }); else window.dispatchEvent(new CustomEvent(OPEN_TICKET_EVENT, { detail: ticket })); } };
        const options = { description: typeof row.body === "string" ? row.body : undefined, action, duration: row.priority === "urgent" ? 20_000 : 8_000 };
        if (row.priority === "urgent" && row.audience === "staff") toast.error(row.title, options); else toast(row.title, options);
      })
      .subscribe((status) => { if (status === "SUBSCRIBED") void qc.invalidateQueries({ queryKey: ["support", userId] }); });
    return () => { void supabase.removeChannel(channel); };
  }, [userId, qc, navigate]);
}

/** Support-ticket bell for DealerIQ platform administrators: unread count stays until each ticket is opened. */
export function SupportBell({ userId, className }: { userId: string; className?: string }) {
  const q = useQuery(supportAlertsQuery(userId, "staff"));
  const n = q.data?.unread ?? 0; const urgent = q.data?.urgent ?? false;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={cn("relative size-11 p-0", className)} aria-label={n ? `Support tickets, ${n} unread${urgent ? ", urgent" : ""}` : "Support tickets, none unread"}>
          <BellRing className="size-5" />
          {n > 0 && <span className={cn("absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-center text-[10px] font-bold leading-5 text-destructive-foreground", urgent && "ring-2 ring-destructive/40")}>{badgeText(n)}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-1rem)]">
        <DropdownMenuLabel>Support tickets{n ? ` · ${n} unread` : ""}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {n === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">No unread ticket alerts.</p>}
        {(q.data?.items ?? []).map((a) => (
          <DropdownMenuItem key={a.id} asChild>
            <Link to="/super-admin/support" search={{ ticket: a.ticket_id }} className="flex flex-col items-start gap-0.5">
              <span className={cn("text-sm font-semibold", a.priority === "urgent" && "text-destructive")}>{a.title}</span>
              <span className="text-xs text-muted-foreground">{a.body} · {when(a.created_at)}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link to="/super-admin/support">Open Support Tickets</Link></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
