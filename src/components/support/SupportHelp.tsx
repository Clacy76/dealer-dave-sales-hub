import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, LifeBuoy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { dealershipQuery } from "@/lib/queries";
import { badgeText } from "@/lib/alerts/alerts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { CATEGORIES, PRIORITIES, myTicketsQuery, supportAlertsQuery, supportError, ticketInput, ticketLabel, when, type Category, type Priority } from "@/lib/support/support";
import { PriorityBadge, StatusBadge, TicketThread } from "./TicketThread";

export const OPEN_TICKET_EVENT = "dealeriq:support-open-ticket";
type View = { name: "new" } | { name: "list" } | { name: "thread"; id: string } | { name: "done"; id: string; number: number };
const field = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground";

/** Header "Help / Report an issue" for every dealership member, salespeople included. Store and reporter come from the signed-in session. */
export function SupportHelp({ dealershipId, userId, className }: { dealershipId: string; userId: string; className?: string }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ name: "new" });
  const alerts = useQuery(supportAlertsQuery(userId, "reporter", dealershipId));
  const unread = alerts.data?.unread ?? 0;
  useEffect(() => {
    const onOpen = (e: Event) => { const id = (e as CustomEvent<string>).detail; if (typeof id === "string") { setView({ name: "thread", id }); setOpen(true); } };
    window.addEventListener(OPEN_TICKET_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TICKET_EVENT, onOpen);
  }, []);
  const tab = view.name === "new" || view.name === "done" ? "new" : "list";
  return (
    <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (o && view.name !== "thread") setView(unread > 0 ? { name: "list" } : { name: "new" }); }}>
      <SheetTrigger asChild>
        <Button variant="ghost" className={cn("relative min-h-11 min-w-11 gap-2 px-2", className)} aria-label={unread ? `Help / Report an issue, ${unread} unread ticket update${unread === 1 ? "" : "s"}` : "Help / Report an issue"}>
          <LifeBuoy className="size-5" /><span className="hidden xl:inline">Help</span>
          {unread > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-center text-[10px] font-bold leading-5 text-destructive-foreground">{badgeText(unread)}</span>}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <SheetHeader className="border-b p-4 text-start">
          <SheetTitle>Help / Report an issue</SheetTitle>
          <SheetDescription>Send a ticket to DealerIQ Support and follow the replies here.</SheetDescription>
        </SheetHeader>
        <div role="tablist" aria-label="Support" className="flex gap-1 border-b p-2">
          <button role="tab" aria-selected={tab === "new"} onClick={() => setView({ name: "new" })} className={cn("min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold", tab === "new" ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>Report an issue</button>
          <button role="tab" aria-selected={tab === "list"} onClick={() => setView({ name: "list" })} className={cn("min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold", tab === "list" ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>My Tickets{unread > 0 ? ` (${badgeText(unread)} new)` : ""}</button>
        </div>
        <div className="flex-1 p-4">
          {view.name === "new" && <NewTicket dealershipId={dealershipId} userId={userId} email={user?.email ?? null} onDone={(id, number) => { setView({ name: "done", id, number }); void qc.invalidateQueries({ queryKey: ["support", userId] }); }} />}
          {view.name === "done" && <div role="status" className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-4">
            <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5 text-primary" />Ticket {ticketLabel(view.number)} received</p>
            <p className="text-sm text-muted-foreground">DealerIQ Support has been alerted. Replies and status changes will show on the Help button and in My Tickets.</p>
            <div className="flex flex-wrap gap-2"><Button className="min-h-11" onClick={() => setView({ name: "thread", id: view.id })}>View ticket</Button><Button className="min-h-11" variant="outline" onClick={() => setView({ name: "new" })}>Report another issue</Button></div>
          </div>}
          {view.name === "list" && <MyTickets dealershipId={dealershipId} userId={userId} onOpen={(id) => setView({ name: "thread", id })} onNew={() => setView({ name: "new" })} />}
          {view.name === "thread" && <TicketThread key={view.id} userId={userId} ticketId={view.id} onBack={() => setView({ name: "list" })} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function NewTicket({ dealershipId, userId, email, onDone }: { dealershipId: string; userId: string; email: string | null; onDone: (id: string, number: number) => void }) {
  const dealer = useQuery(dealershipQuery(dealershipId));
  const [subject, setSubject] = useState(""); const [category, setCategory] = useState<Category>("other");
  const [priority, setPriority] = useState<Priority>("normal"); const [description, setDescription] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // Same id for retries of the same submission, so a double tap or a flaky connection never files two tickets.
  const requestId = useRef(crypto.randomUUID());
  const create = useMutation({
    mutationFn: async () => {
      const parsed = ticketInput.safeParse({ subject, category, priority, description });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Please check the details.");
      const { data, error } = await supabase.rpc("support_ticket_create", { _dealership_id: dealershipId, _subject: parsed.data.subject, _category: parsed.data.category, _description: parsed.data.description, _priority: parsed.data.priority, _request_id: requestId.current });
      if (error) throw new Error(supportError(error.message));
      return data as unknown as { id: string; ticket_number: number };
    },
    onSuccess: (r) => { requestId.current = crypto.randomUUID(); setSubject(""); setDescription(""); setPriority("normal"); setCategory("other"); setProblem(null); toast.success(`Ticket ${ticketLabel(r.ticket_number)} sent`); onDone(r.id, r.ticket_number); },
    onError: (e: Error) => setProblem(e.message),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); setProblem(null); create.mutate(); };
  void userId;
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">Reporting as <b className="text-foreground">{email ?? "your account"}</b> at <b className="text-foreground">{dealer.data?.name ?? "this dealership"}</b>. Your store and name are attached automatically.</p>
      <div className="space-y-1.5"><Label htmlFor="support-subject">Subject</Label><Input id="support-subject" className="h-11" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={140} placeholder="What's going wrong?" required /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="support-category">Category</Label><select id="support-category" className={field} value={category} onChange={(e) => setCategory(e.target.value as Category)}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="space-y-1.5"><Label htmlFor="support-priority">Priority</Label><select id="support-priority" className={field} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>{Object.entries(PRIORITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      </div>
      {priority === "urgent" && <p className="text-xs text-destructive">Urgent is for issues stopping you from selling right now. It is flagged at the top of the DealerIQ Support queue.</p>}
      <div className="space-y-1.5"><Label htmlFor="support-description">Description</Label><Textarea id="support-description" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} placeholder="What happened, on which screen, and what you expected." required /></div>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <Button type="submit" className="min-h-11 w-full" disabled={create.isPending}>{create.isPending ? "Sending…" : "Send ticket"}</Button>
    </form>
  );
}

function MyTickets({ dealershipId, userId, onOpen, onNew }: { dealershipId: string; userId: string; onOpen: (id: string) => void; onNew: () => void }) {
  const q = useQuery(myTicketsQuery(userId, dealershipId));
  if (q.isPending) return <p role="status" className="text-sm text-muted-foreground">Loading your tickets…</p>;
  if (q.isError) return <p role="alert" className="text-sm">{supportError(q.error.message)}</p>;
  if (q.data.length === 0) return <div className="space-y-3 text-sm"><p className="text-muted-foreground">You haven't reported anything at this dealership yet.</p><Button className="min-h-11" onClick={onNew}>Report an issue</Button></div>;
  return (
    <ul aria-label="My tickets" className="space-y-2">
      {q.data.map((t) => (
        <li key={t.id}>
          <button onClick={() => onOpen(t.id)} className={cn("w-full rounded-xl border p-3 text-start hover:bg-muted/50", t.unread > 0 && "border-primary/50 bg-primary/5")}>
            <span className="flex flex-wrap items-center gap-2">
              {t.unread > 0 && <span className="size-2 rounded-full bg-primary" aria-label={`${t.unread} new`} />}
              <span className="font-mono text-xs font-semibold">{ticketLabel(t.ticket_number)}</span><StatusBadge status={t.status} /><PriorityBadge priority={t.priority} status={t.status} />
            </span>
            <span className="mt-1 block truncate text-sm font-semibold">{t.subject}</span>
            <span className="text-xs text-muted-foreground">Updated {when(t.last_activity_at)}{t.unread > 0 ? ` · ${t.unread} new update${t.unread === 1 ? "" : "s"}` : ""}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
